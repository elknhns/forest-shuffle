import { notFound } from "next/navigation";
import React from "react";

import { ModelGallery } from "./model-gallery";

/** A workbench for judging 3D models up close; not part of the public site. */
export default function ModelGalleryPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }
  return <ModelGallery />;
}
