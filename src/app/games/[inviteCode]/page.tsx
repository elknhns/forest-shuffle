import { Badge, Button, Card, Container, Group, Paper, SimpleGrid, Stack, Text, Title } from "@mantine/core";
import Link from "next/link";
import { notFound } from "next/navigation";
import React from "react";

import { getCurrentUser } from "../../../auth/server";
import { getMatchStore, getTableStore } from "../../../game/server";
import type { Match } from "../../../game/match-store";
import type { TableSummary } from "../../../game/table-store";
import { joinFromInvite, startMatch } from "./actions";
import { GameBoard } from "./game-board";
import { LobbyRefresh } from "./lobby-refresh";

type TablePageProps = {
  params: Promise<{ inviteCode: string }>;
};

export default async function TablePage({ params }: TablePageProps) {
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

  const waiting = match.status === "waiting";

  const expansions = ["Base game", ...table.settings.expansions.map(expansionLabel)].join(" · ");
  const visibility = table.settings.visibility === "private" ? "Private link" : "Public lobby";

  return (
    <main className="table-setup-page">
      {waiting ? <LobbyRefresh /> : null}
      <Container py={{ base: 32, sm: 64 }} size="sm">
        <Stack gap="xl">
          <Group justify="space-between">
            <Text c="forest.8" component={Link} fw={800} href="/" size="lg">Forest Shuffle</Text>
            <Badge color="forest" variant="light">{waiting ? "Waiting for players" : "Game started"}</Badge>
          </Group>
          <Paper p={{ base: "lg", sm: "xl" }} radius="lg" shadow="sm" withBorder>
            <Stack align="center" gap="lg">
              <div>
                <Title order={1} ta="center">{match.isMember ? "Your table is ready" : `${table.hostDisplayName}'s table`}</Title>
                <Text c="dimmed" mt="xs" ta="center">Share this code or the page link with your fellow forest keepers.</Text>
              </div>
              <Text className="invite-code" component="code">{table.inviteCode}</Text>
              <SimpleGrid cols={{ base: 1, xs: 3 }} spacing="sm" w="100%">
                <Card padding="md" radius="md" withBorder>
                  <Text c="dimmed" size="xs" tt="uppercase">Visibility</Text>
                  <Text fw={700}>{visibility}</Text>
                </Card>
                <Card padding="md" radius="md" withBorder>
                  <Text c="dimmed" size="xs" tt="uppercase">In the lobby</Text>
                  <Text fw={700}>{table.playerDisplayNames.join(" · ")}</Text>
                  <Text c="dimmed" size="sm">{table.playerCount} of {table.settings.maxPlayers} seats</Text>
                </Card>
                <Card padding="md" radius="md" withBorder>
                  <Text c="dimmed" size="xs" tt="uppercase">Cards</Text>
                  <Text fw={700}>{expansions}</Text>
                </Card>
              </SimpleGrid>
              {waiting ? (
                <TableAction match={match} signedIn={user !== null} table={table} />
              ) : (
                <Text fw={700}>This game has already started without you.</Text>
              )}
              <Button component="a" href="/games/new" variant="light">Browse more tables</Button>
            </Stack>
          </Paper>
        </Stack>
      </Container>
    </main>
  );
}

type TableActionProps = { table: TableSummary; match: Match; signedIn: boolean };

/** The one thing this visitor can do next in the waiting room. */
function TableAction({ table, match, signedIn }: TableActionProps) {
  if (!signedIn) {
    const next = encodeURIComponent(`/games/${table.inviteCode}`);
    return <Button component="a" href={`/login?next=${next}`}>Sign in to join</Button>;
  }
  if (!match.isMember) {
    return table.playerCount < table.settings.maxPlayers ? (
      <form action={joinFromInvite.bind(null, table.inviteCode)}>
        <Button type="submit">Join this table</Button>
      </form>
    ) : (
      <Text fw={700}>This table is full.</Text>
    );
  }
  if (table.settings.expansions.length > 0) {
    return <Text fw={700}>Expansions are not playable yet. Host a base-game table to play.</Text>;
  }
  if (!match.isHost) {
    return <Text fw={700}>Waiting for {table.hostDisplayName} to start the game.</Text>;
  }
  return (
    <form action={startMatch.bind(null, table.inviteCode)}>
      <Button disabled={table.playerCount < 2} type="submit">
        {table.playerCount < 2 ? "Waiting for a second player" : `Start with ${table.playerCount} players`}
      </Button>
    </form>
  );
}

function expansionLabel(expansion: "alpine" | "woodland-edge" | "exploration"): string {
  switch (expansion) {
    case "alpine":
      return "Alpine";
    case "woodland-edge":
      return "Woodland Edge";
    case "exploration":
      return "Exploration";
  }
}
