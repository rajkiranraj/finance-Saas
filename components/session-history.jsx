"use client";

// Keep bfcache restores intact. A full reload on every persisted `pageshow`
// caused visible refreshes when users returned to the app with browser history.
export function SessionHistory() {
  return null;
}
