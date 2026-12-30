import Link from "next/link";
import React from "react";

import type { SignedInUser } from "../../auth/service";
import { createRoom } from "../games/actions";
import styles from "./home.module.css";
import { HomeScreenButton } from "./home-screen-button";
import { MistyForest } from "./misty-forest";
import { SiteHeader } from "./site-header";
import { SubmitButton } from "./submit-button";

/** `waitingGames` is the number of games in which it is this player's turn. */
export function HomeContent({ user, waitingGames }: { user: SignedInUser | null; waitingGames: number }) {
  return (
    <MistyForest>
      <SiteHeader bare user={user} />
      <h1 className={`display ${styles.title}`}>Forest Shuffle 3D</h1>
      <div className={styles.start}>
        <div className={styles.actions}>
          <form action={createRoom}><SubmitButton main mist="enter" pending="Creating the room…">Create a room</SubmitButton></form>
          <Link className="button" href="/learn">Learn to play</Link>
        </div>
        <p className={styles.note}>
          {waitingGames > 0 ? (
            <Link href="/games">It is your turn in {waitingGames === 1 ? "a game" : `${waitingGames} games`}</Link>
          ) : (
            "Alone against bots, or with up to 5 players. No account needed."
          )}
        </p>
        <HomeScreenButton />
      </div>
    </MistyForest>
  );
}
