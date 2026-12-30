import type { Metadata } from "next";
import React from "react";

import { getCurrentUser } from "../../../auth/server";
import { Tutorial } from "./tutorial";

export const metadata: Metadata = { title: "Tutorial of Forest Shuffle 3D" };

export default async function TutorialPage() {
  const user = await getCurrentUser();
  return <Tutorial name={user?.displayName ?? "Guest"} />;
}
