import { useSyncExternalStore } from "react";

/** A text this device keeps in localStorage, shared by the open tabs. */
export function localStore(key: string) {
  const listeners = new Set<() => void>();
  /** In memory too: storage can be blocked or full. */
  let memory: string | null | undefined;

  const read = (): string | null => {
    if (memory === undefined) {
      try {
        memory = localStorage.getItem(key);
      } catch {
        memory = null;
      }
    }
    return memory;
  };

  const write = (text: string) => {
    memory = text;
    try {
      localStorage.setItem(key, text);
    } catch {
      // This page still remembers it.
    }
    listeners.forEach((listener) => listener());
  };

  const subscribe = (listener: () => void) => {
    // Another tab changed it.
    const onStorage = (event: StorageEvent) => {
      if (event.key !== key && event.key !== null) return;
      memory = undefined;
      listener();
    };
    listeners.add(listener);
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  };

  return {
    read,
    write,
    /** What `select` makes of it (a primitive: it is compared on every
     * change); `null` on the server and while hydrating. */
    useValue: <T extends string | null>(
      select: (text: string | null) => T,
    ): T | null =>
      useSyncExternalStore(
        subscribe,
        () => select(read()),
        () => null,
      ),
  };
}
