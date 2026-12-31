"use client";

import React, { useCallback, useEffect, useState } from "react";

/** Mostly the connection broke while something was sent. The page comes back by itself once the site answers again. */
export default function ErrorPage() {
  const [state, setState] = useState<"idle" | "trying" | "failed">("idle");
  const retry = useCallback(async () => {
    setState("trying");
    try {
      // Loading the page anew without a connection would leave nothing but an error of the browser.
      const answer = await fetch("/icon.png", { method: "HEAD", cache: "no-store" });
      if (answer.ok) {
        window.location.reload();
        return;
      }
    } catch {
      // Still no connection.
    }
    setState("failed");
  }, []);
  useEffect(() => {
    const onOnline = () => void retry();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [retry]);
  return (
    <main className="page">
      <h1 className="display">That did not get through</h1>
      <p>The connection may have been lost for a moment. Your rooms and games are safe.</p>
      <button className="button" data-main="" disabled={state === "trying"} onClick={() => void retry()} type="button">{state === "trying" ? "Trying…" : "Try again"}</button>
      {state === "failed" ? <p className="problem" role="alert">Still no connection. Check your internet and try again.</p> : null}
    </main>
  );
}
