"use client";

import { useEffect } from "react";

/** Registers the offline service worker (production builds only; dev stays cache-free). */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      /* offline support is optional */
    });
  }, []);
  return null;
}

/** Forget offline copies of private pages (library). Called on sign-out and on the sign-in page. */
export async function clearPrivateOfflineCopies() {
  try {
    navigator.serviceWorker?.controller?.postMessage("clear-private");
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith("vyra-private-")).map((k) => caches.delete(k)));
  } catch {
    /* no Cache API (e.g. insecure context): nothing was stored */
  }
}

/** Mount on the sign-in page: whoever signs in next starts with no private copies. */
export function ClearPrivateOfflineCopies() {
  useEffect(() => {
    void clearPrivateOfflineCopies();
  }, []);
  return null;
}
