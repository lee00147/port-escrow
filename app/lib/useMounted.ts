import { useSyncExternalStore } from "react";

const noop = () => () => {};

/** SSR/프리렌더에서는 false, 브라우저 hydration 이후 true */
export function useMounted() {
  return useSyncExternalStore(noop, () => true, () => false);
}
