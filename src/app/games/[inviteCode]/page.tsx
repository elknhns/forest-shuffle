import Link from "next/link";
import { notFound } from "next/navigation";
import React from "react";

import { getCurrentUser } from "../../../auth/server";
import { getMatchStore, getTableStore } from "../../../game/server";
import { SiteHeader } from "../../components/site-header";
import { Room } from "./room";

type RoomPageProps = {
  params: Promise<{ inviteCode: string }>;
};

export default async function RoomPage({ params }: RoomPageProps) {
  const { inviteCode } = await params;
  const user = await getCurrentUser();
  const [table, match] = await Promise.all([
    getTableStore().findByInviteCode(inviteCode),
    getMatchStore().find(inviteCode, user?.id ?? null)
  ]);
  if (!table || !match) {
    notFound();
  }
  if (match.view || match.status === "waiting") {
    // The same component for waiting and playing, so the 3D world lives on when the game starts.
    return <Room header={<SiteHeader room={{ path: `/games/${table.inviteCode}`, isSeated: table.players.some(({ userId }) => userId === user?.id) }} user={user} />} key={table.inviteCode} table={table} user={user} view={match.view} />;
  }
  return (
    <>
      <SiteHeader user={user} />
      <main className="page">
        <h1 className="display">{match.status === "abandoned" ? "This room is closed" : "This game has begun without you"}</h1>
        <p>{match.status === "abandoned" ? `${table.hostDisplayName} closed it before the game started.` : "Players can only join before the game starts."}</p>
        <Link className="button" href="/games">See other rooms</Link>
      </main>
    </>
  );
}
