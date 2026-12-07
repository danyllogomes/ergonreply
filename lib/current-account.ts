/**
 * The Instagram account picked in the header, kept in this browser. Every
 * screen's account filter follows it, so switching once switches everywhere.
 */
const KEY = "tessera:instagram-account";
const EVENT = "tessera:instagram-account";

export function readCurrentAccount(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** `source` marks who changed it, so that one does not react to itself. */
export function setCurrentAccount(id: string | null, source?: string): void {
  try {
    if (id && id !== "all") window.localStorage.setItem(KEY, id);
    else window.localStorage.removeItem(KEY);
  } catch {
    // private mode: the switch still applies to this page
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { id: id && id !== "all" ? id : null, source } }));
}

export function onCurrentAccountChange(listener: (id: string | null, source?: string) => void): () => void {
  const handle = (event: Event) => {
    const detail = (event as CustomEvent<{ id: string | null; source?: string }>).detail;
    listener(detail.id, detail.source);
  };
  window.addEventListener(EVENT, handle);
  return () => window.removeEventListener(EVENT, handle);
}
