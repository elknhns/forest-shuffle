import React from "react";

import { getCurrentUser } from "../auth/server";
import { getMatchStore } from "../game/server";
import { HomeContent } from "./components/home-content";

export default async function HomePage() {
  const user = await getCurrentUser();
  const games = user ? await getMatchStore().listUnfinished(user.id) : [];
  return <HomeContent user={user} waitingGames={games.filter(({ yourTurn }) => yourTurn).length} />;
}
