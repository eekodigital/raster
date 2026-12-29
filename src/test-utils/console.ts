import { act, type ReactElement } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { vi } from "vite-plus/test";

/** What a render wrote to the console. */
export type Logged = { errors: string[]; warnings: string[] };

const text = (args: unknown[]) => args.map(String).join(" ");

/**
 * Runs `fn` with `console.error` and `console.warn` captured (and silenced), and returns what
 * `fn` returned with what it logged. React's warnings (a repeated key, a hydration mismatch) go
 * to `console.error`; the library's development warnings to `console.warn`.
 */
export function capturing<T>(fn: () => T): { result: T } & Logged {
  const errors: string[] = [];
  const warnings: string[] = [];
  const error = vi.spyOn(console, "error").mockImplementation((...a) => void errors.push(text(a)));
  const warn = vi.spyOn(console, "warn").mockImplementation((...a) => void warnings.push(text(a)));
  try {
    return { result: fn(), errors, warnings };
  } finally {
    error.mockRestore();
    warn.mockRestore();
  }
}

/**
 * What React says about `ui` in a browser: rendered from nothing (a repeated key, an invalid
 * prop) and hydrated over its own server-rendered HTML (a hydration mismatch). Both are
 * collected from `console.error` and from React's own recoverable-error hook.
 */
export async function reactSays(ui: ReactElement): Promise<Logged & { hydrated: string }> {
  const logged: Logged = { errors: [], warnings: [] };
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const error = vi
    .spyOn(console, "error")
    .mockImplementation((...a) => void logged.errors.push(text(a)));
  const warn = vi
    .spyOn(console, "warn")
    .mockImplementation((...a) => void logged.warnings.push(text(a)));
  const host = document.createElement("div");
  try {
    const fresh = createRoot(document.createElement("div"));
    await act(async () => fresh.render(ui));
    await act(async () => fresh.unmount());

    host.innerHTML = renderToString(ui);
    const html = host.innerHTML;
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(host, ui, {
        onRecoverableError: (e) => void logged.errors.push(String((e as Error).message ?? e)),
      });
    });
    await act(async () => root.unmount());
    return { ...logged, hydrated: html };
  } finally {
    error.mockRestore();
    warn.mockRestore();
  }
}
