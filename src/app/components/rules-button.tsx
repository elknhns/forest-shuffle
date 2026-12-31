"use client";

import { Modal } from "@mantine/core";
import React, { useState } from "react";

import { Rules } from "../learn/rules";

/** Shows the rules above the room, so nobody has to leave it to look something up. */
export function RulesButton({ className = "button", plain = false, children = "How to play" }: { className?: string; plain?: boolean; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button aria-expanded={open} aria-label="How to play" className={className} data-plain={plain ? "" : undefined} onClick={() => setOpen(true)} title="How to play" type="button">{children}</button>
      <Modal onClose={() => setOpen(false)} opened={open} size="52rem" title="How to play"><Rules /></Modal>
    </>
  );
}
