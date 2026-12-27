import Link from "next/link";
import React from "react";

import { getCurrentUser } from "../../auth/server";
import { getMatchStore, getTableStore } from "../../game/server";
import { turnLimits } from "../../game/room";
import { SiteHeader } from "../components/site-header";
import { SubmitButton } from "../components/submit-button";
import { createRoom, joinPublicRoom, openRoom } from "./actions";
import styles from "./rooms.module.css";

export default async function RoomsPage() {
  const user = await getCurrentUser();
  const [mine, open] = await Promise.all([
    user ? getMatchStore().listUnfinished(user.id) : [],
    getTableStore().listPublicWaiting(user?.id ?? null)
  ]);
  const others = open.filter(({ hasJoined }) => !hasJoined);

  return (
    <>
      <SiteHeader user={user} />
      <main className="page">
        <div className={styles.top}>
          <h1 className="display">Rooms</h1>
          <form action={createRoom}><SubmitButton main mist="enter" pending="Creating the room…">Create a room</SubmitButton></form>
          <form action={openRoom} className={styles.code}>
            <label className="field">
              Room code
              <input autoCapitalize="characters" autoComplete="off" className="input" maxLength={6} minLength={6} name="code" required />
            </label>
            <SubmitButton mist="enter" pending="Opening…">Open</SubmitButton>
          </form>
        </div>

        {mine.length > 0 ? (
          <section>
            <h2 className="display">Your games</h2>
            <ul className={styles.rooms}>
              {mine.map((game) => (
                <li data-turn={game.yourTurn} key={game.inviteCode}>
                  <div>
                    <strong>{game.yourTurn ? "Your turn" : game.status === "active" ? "Waiting for others" : "Not started yet"}</strong>
                    <span>{game.playerDisplayNames.join(", ")}</span>
                  </div>
                  <Link className="button" data-main={game.yourTurn ? "" : undefined} href={`/games/${game.inviteCode}`}>{game.yourTurn ? "Play" : "Open"}</Link>
                </li>
              ))}
            </ul>
            {user?.isGuest ? (
              <p className="hint">You play as a guest, so only this browser remembers these games. <Link href="/register">Create an account</Link> to keep them.</p>
            ) : null}
          </section>
        ) : null}

        <section>
          <h2 className="display">Open to anyone</h2>
          {others.length === 0 ? <p>Nobody is waiting for players right now. Create a room and choose “Anyone” in its settings to appear here.</p> : null}
          <ul className={styles.rooms}>
            {others.map(({ inviteCode, hostDisplayName, players, settings }) => (
              <li key={inviteCode}>
                <div>
                  <strong>{hostDisplayName}&apos;s room</strong>
                  <span>{players.length} of {settings.maxPlayers} players, {timePerTurn(settings.turnSeconds)}</span>
                </div>
                <form action={joinPublicRoom.bind(null, inviteCode)}><SubmitButton mist="enter" pending="Joining…">Join</SubmitButton></form>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </>
  );
}

function timePerTurn(seconds: number | null): string {
  const limit = turnLimits.find((option) => option.seconds === seconds);
  return seconds === null || !limit ? "no time limit" : `${limit.label} per turn`;
}
