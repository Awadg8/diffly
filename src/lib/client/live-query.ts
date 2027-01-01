import { errorCode } from "./error-code";

const RETRY_MS = 10_000;

/** Firestore reports both cases as failed-precondition. Only the message tells them apart. */
const isIndexError = (error: unknown) =>
  errorCode(error) === "failed-precondition" && /requires an index/i.test(String((error as Error).message));
export const isIndexBuilding = (error: unknown) => isIndexError(error) && /currently building/i.test(String((error as Error).message));

export const liveQueryMessage = (error: unknown) =>
  isIndexError(error)
    ? "Some data could not be loaded because a database index is missing. An admin needs to deploy the Firestore indexes."
    : "Some data could not be loaded. Reload the page to try again.";

/** Queries waiting for an index, so the page can say so once however many there are. */
const waiting = new Set<object>();
const subscribers = new Set<() => void>();
function setWaiting(key: object, value: boolean) {
  if (waiting.has(key) === value) return;
  if (value) waiting.add(key);
  else waiting.delete(key);
  subscribers.forEach((notify) => notify());
}
export const isPreparing = () => waiting.size > 0;
export const onPreparingChange = (notify: () => void) => {
  subscribers.add(notify);
  return () => void subscribers.delete(notify);
};

/**
 * Firestore ends a live query for good when it fails. New indexes take minutes to
 * build after a deploy, so start the query again until they are ready.
 */
export function watchQuery(
  listen: (onData: () => void, onError: (error: unknown) => void) => () => void,
  onError: (error: unknown) => void,
): () => void {
  const key = {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopListening = () => {};
  const start = () => {
    stopListening = listen(
      () => setWaiting(key, false),
      (error) => {
        if (isIndexBuilding(error)) {
          setWaiting(key, true);
          timer = setTimeout(start, RETRY_MS);
        } else {
          setWaiting(key, false);
          onError(error);
        }
      },
    );
  };
  start();
  return () => {
    clearTimeout(timer);
    stopListening();
    setWaiting(key, false);
  };
}
