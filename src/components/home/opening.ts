/** What the page waits for while the loader covers it. Once open it stays open, until the page is loaded again. */
function gate() {
  let open = () => {};
  const promise = new Promise<void>((resolve) => (open = resolve));
  return { promise, open };
}

/** The 3D scene may start to assemble. */
export const sceneGate = gate();
/** Text may play in. */
export const textGate = gate();

let loaded = 0;
/** How much of the page is there, from 0 to 1. */
export const loadedPart = () => loaded;
export const reportLoaded = (part: number) => {
  loaded = Math.max(loaded, part);
};
