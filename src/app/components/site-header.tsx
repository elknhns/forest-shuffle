import Link from "next/link";
import React from "react";

import type { SignedInUser } from "../../auth/service";
import { leaveAccount } from "../games/actions";
import { CardAvatar } from "./card-avatar";
import { SoundButton } from "./sound-button";

/** `bare` leaves out the name of the site, for the home page that already shows it. */
export function SiteHeader({ user, bare = false }: { user: SignedInUser | null; bare?: boolean }) {
  return (
    <header className="site-header">
      {bare ? <span /> : <Link className="brand" href="/">Forest Shuffle 3D</Link>}
      <nav aria-label="Main" className="site-links">
        {bare ? null : <Link href="/learn">How to play</Link>}
        <Link href="/games">Rooms</Link>
        {user ? (
          <span className="who">
            <CardAvatar card={user.avatarCard} name={user.displayName} />
            {user.displayName}
          </span>
        ) : null}
        {user && !user.isGuest ? (
          <form action={leaveAccount}><button className="button" data-plain="" type="submit">Sign out</button></form>
        ) : (
          <Link href="/login">Sign in</Link>
        )}
        <SoundButton />
      </nav>
    </header>
  );
}
