import Link from "next/link";
import React from "react";

import type { SignedInUser } from "../../auth/service";
import { leaveAccount } from "../games/actions";
import { CardAvatar } from "./card-avatar";
import { ReloadOnReturn } from "./reload-on-return";
import { RulesButton } from "./rules-button";
import { SoundButton } from "./sound-button";

type SiteHeaderProps = {
  user: SignedInUser | null;
  /** Leaves out the name of the site, for the home page that already shows it. */
  bare?: boolean;
  /** Within a room nothing up here leads out of it by accident. Whoever has a seat leaves through the room itself. */
  room?: { path: string; isSeated: boolean };
};

export function SiteHeader({ user, bare = false, room }: SiteHeaderProps) {
  const back = room ? `?next=${encodeURIComponent(room.path)}` : "";
  return (
    <header className="site-header">
      {bare ? <span /> : room?.isSeated ? <span className="brand">Forest Shuffle 3D</span> : <Link className="brand" href="/">Forest Shuffle 3D</Link>}
      <nav aria-label="Main" className="site-links">
        {room ? <RulesButton plain /> : bare ? null : <Link href="/learn">How to play</Link>}
        {room?.isSeated ? null : <Link href="/games">Rooms</Link>}
        {user ? (
          <span className="who">
            <CardAvatar card={user.avatarCard} name={user.displayName} />
            {user.displayName}{user.isGuest ? " (guest)" : ""}
          </span>
        ) : null}
        {!user ? (
          <Link href={`/login${back}`}>Sign in</Link>
        ) : room?.isSeated ? null : user.isGuest ? (
          // A guest already has a name here. The page behind it also lets an existing account sign in.
          <Link href={`/register${back}`}>Create account</Link>
        ) : (
          <form action={leaveAccount}><button className="button" data-plain="" type="submit">Sign out</button></form>
        )}
        <ReloadOnReturn />
        <SoundButton />
      </nav>
    </header>
  );
}
