"use client";
import { useEffect } from "react";

export function SessionHistory() {
  useEffect(() => {
    function recheckSession(event) {
      if (event.persisted) window.location.reload();
    }
    window.addEventListener("pageshow", recheckSession);
    return () => window.removeEventListener("pageshow", recheckSession);
  }, []);
  return null;
}
