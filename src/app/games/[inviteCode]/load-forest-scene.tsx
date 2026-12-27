"use client";

import dynamic from "next/dynamic";
import React, { useEffect } from "react";

type Fallback = { onUnavailable?: () => void };

/** Stands in when the code for 3D could not be downloaded, so the cards take over instead of the whole page failing. */
function NoScene({ onUnavailable }: Fallback) {
  useEffect(() => onUnavailable?.(), [onUnavailable]);
  return <></>;
}

export const ForestScene = dynamic(
  () =>
    import("./forest-3d/forest-scene").catch((error: unknown) => {
      console.error("The 3D forest could not be downloaded", error);
      return { default: NoScene };
    }),
  { ssr: false }
);
