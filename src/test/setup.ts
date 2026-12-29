import "@testing-library/jest-dom/vitest";
import { AsyncLocalStorage } from "node:async_hooks";

const GLOBAL_STORAGE_KEY = Symbol.for("tanstack-start:start-storage-context");
const globalObj = globalThis as typeof globalThis & {
  [GLOBAL_STORAGE_KEY]?: AsyncLocalStorage<unknown>;
};

if (!globalObj[GLOBAL_STORAGE_KEY]) {
  globalObj[GLOBAL_STORAGE_KEY] = new AsyncLocalStorage<unknown>();
}

globalObj[GLOBAL_STORAGE_KEY].enterWith({
  startOptions: {},
  executedRequestMiddlewares: new Set(),
  handlerType: "serverFn",
  request: new Request("http://localhost:3000"),
});

Object.defineProperty(window, "scrollTo", {
  writable: true,
  value: () => {},
});

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});
