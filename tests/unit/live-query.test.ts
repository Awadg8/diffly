import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isPreparing, liveQueryMessage, onPreparingChange, watchQuery } from "@/lib/client/live-query";

// Firestore's own wording.
const building = {
  code: "failed-precondition",
  message: "The query requires an index. That index is currently building and cannot be used yet. See its status here: https://…",
};
const missing = { code: "failed-precondition", message: "The query requires an index. You can create it here: https://…" };
const denied = { code: "permission-denied", message: "Missing or insufficient permissions." };

describe("live queries", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  /** Fails with each error in turn, then returns data. */
  const setup = (...errors: unknown[]) => {
    const unsubscribe = vi.fn();
    const listen = vi.fn((onData: () => void, onError: (e: unknown) => void) => {
      if (errors.length) onError(errors.shift());
      else onData();
      return unsubscribe;
    });
    const onError = vi.fn();
    return { listen, onError, unsubscribe, stop: watchQuery(listen, onError) };
  };

  it("retries while an index is building, then clears the notice", () => {
    const changed = vi.fn();
    const off = onPreparingChange(changed);
    const q = setup(building, building);
    expect(isPreparing()).toBe(true);
    vi.advanceTimersByTime(10_000);
    expect(isPreparing()).toBe(true);
    vi.advanceTimersByTime(10_000);
    expect(isPreparing()).toBe(false);
    vi.advanceTimersByTime(60_000);
    expect(q.listen).toHaveBeenCalledTimes(3);
    expect(q.onError).not.toHaveBeenCalled();
    expect(changed).toHaveBeenCalledTimes(2);
    q.stop();
    off();
  });

  it.each([missing, denied])("reports other failures once, without retrying", (error) => {
    const q = setup(error);
    vi.advanceTimersByTime(60_000);
    expect(q.listen).toHaveBeenCalledTimes(1);
    expect(q.onError).toHaveBeenCalledExactlyOnceWith(error);
    expect(isPreparing()).toBe(false);
  });

  it("stops retrying when the page is left", () => {
    const q = setup(building, building);
    q.stop();
    vi.advanceTimersByTime(60_000);
    expect(q.listen).toHaveBeenCalledTimes(1);
    expect(q.unsubscribe).toHaveBeenCalled();
    expect(isPreparing()).toBe(false);
  });

  it("says when an index is missing, because reloading won't help", () => {
    expect(liveQueryMessage(missing)).toMatch(/index is missing/);
    expect(liveQueryMessage(denied)).toMatch(/Reload/);
  });
});
