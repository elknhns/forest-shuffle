import Link from "next/link";
import { notFound } from "next/navigation";
import React from "react";

import { getCurrentUser } from "../../../auth/server";
import { getMatchStore, getTableStore } from "../../../game/server";
import { SiteHeader } from "../../components/site-header";
import { GameBoard } from "./game-board";
import { LobbyRefresh } from "./lobby-refresh";
import { WaitingRoom } from "./waiting-room";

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
  if (match.view) {
    return <GameBoard initialView={match.view} inviteCode={table.inviteCode} />;
  }
  if (match.status === "waiting") {
    return (
      <>
        <LobbyRefresh />
        <SiteHeader user={user} />
        <WaitingRoom table={table} user={user} />
      </>
    );
  }
  return (
    <>
      <SiteHeader user={user} />
      <main className="page">
        <h1 className="display">{match.status === "abandoned" ? "This room is closed" : "This game has begun without you"}</h1>
        <p>{match.status === "abandoned" ? `${table.hostDisplayName} closed it before the game started.` : "Players can only join before the host starts the game."}</p>
        <Link className="button" href="/games">See other rooms</Link>
      </main>
    </>
  );
}
