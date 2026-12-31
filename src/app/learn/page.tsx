import type { Metadata } from "next";
import Link from "next/link";
import React from "react";

import { getCurrentUser } from "../../auth/server";
import { SiteHeader } from "../components/site-header";
import { SubmitButton } from "../components/submit-button";
import { createRoom } from "../games/actions";
import { Rules } from "./rules";
import styles from "./learn.module.css";

export const metadata: Metadata = { title: "How to play Forest Shuffle 3D" };

export default async function LearnPage() {
  return (
    <>
      <SiteHeader user={await getCurrentUser()} />
      <main className={`page ${styles.page}`}>
        <h1 className="display">How to play</h1>
        <p className={styles.lead}>Plant trees, invite animals and plants to live around them, and have the most valuable forest when winter comes.</p>
        <div className={styles.try}>
          <Link className="button" data-main="" href="/learn/play">Play the tutorial</Link>
          <p className="hint">A short game that shows you every move. About 3 minutes, no account needed.</p>
        </div>

        <Rules />

        <form action={createRoom}><SubmitButton main pending="Creating the room…">Create a room</SubmitButton></form>
      </main>
    </>
  );
}
