"use client";

import { useEffect } from "react";

/** The Back button may bring a page back as it was before somebody signed in or out. It then loads again. */
export function ReloadOnReturn() {
  useEffect(() => {
    const reload = (event: PageTransitionEvent) => event.persisted && window.location.reload();
    window.addEventListener("pageshow", reload);
    return () => window.removeEventListener("pageshow", reload);
  }, []);
  return null;
}
