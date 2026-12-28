"use client";

import React, { useEffect } from "react";
import { useFormStatus } from "react-dom";

import { useMist } from "./mist";

type SubmitButtonProps = {
  children: React.ReactNode;
  pending: string;
  main?: boolean;
  plain?: boolean;
  disabled?: boolean;
  /** For screen readers, when the text alone does not say what it is about. */
  label?: string;
  /** For a form that enters or leaves a room; mist covers the screen until the next page is there. */
  mist?: "enter" | "leave";
};

/** Says what is happening while its form is on the way, and cannot be pressed twice. */
export function SubmitButton({ children, pending, main = false, plain = false, disabled = false, label, mist }: SubmitButtonProps) {
  const status = useFormStatus();
  const { cover, lift } = useMist();
  const covering = mist !== undefined && status.pending;
  useEffect(() => {
    if (covering) {
      void cover(mist === "enter" ? "Growing the forest" : undefined);
      // The form came back without leaving the page, or the next page is there.
      return lift;
    }
  }, [cover, covering, lift, mist]);

  return (
    <button aria-label={status.pending ? undefined : label} className="button" data-main={main ? "" : undefined} data-plain={plain ? "" : undefined} disabled={disabled || status.pending} type="submit">
      {status.pending ? pending : children}
    </button>
  );
}
