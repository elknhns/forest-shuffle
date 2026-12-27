"use client";

import React from "react";
import { useFormStatus } from "react-dom";

type SubmitButtonProps = { children: React.ReactNode; pending: string; main?: boolean; disabled?: boolean };

/** Says what is happening while its form is on the way, and cannot be pressed twice. */
export function SubmitButton({ children, pending, main = false, disabled = false }: SubmitButtonProps) {
  const status = useFormStatus();
  return (
    <button className="button" data-main={main ? "" : undefined} disabled={disabled || status.pending} type="submit">
      {status.pending ? pending : children}
    </button>
  );
}
