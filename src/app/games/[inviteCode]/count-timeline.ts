import { scoreGroups, type ScoreGroup } from "../../../game/engine/scoring";
import type { PlayerView } from "../../../game/engine/view";

/** Seconds since the blizzard passed: when each part begins, and how long each group but the last one takes. */
export const count = { first: 2.5, group: 3, pause: 14.5, last: 15.6, winner: 19.4, table: 23.4 } as const;
/** The numbers stand still for a moment before the next group. */
const [COUNTING, COUNTING_LAST] = [1.9, 3];

export const groupLabels: Record<ScoreGroup, string> = { cave: "Cave", trees: "Trees", above: "Above the trees", below: "Below the trees", beside: "Beside the trees" };

export type Frame = {
  phase: "opening" | "group" | "pause" | "winner" | "table";
  /** What is being counted. */
  group: ScoreGroup | null;
  /** What everybody has so far, in the order of the seats. */
  totals: number[];
  /** How much of each group has been counted, from 0 to 1. */
  share: Record<ScoreGroup, number>;
};

export const pointsOf = ({ score }: PlayerView): Record<ScoreGroup, number> => score?.groups ?? { cave: 0, trees: 0, above: 0, below: 0, beside: 0 };
const totalOf = ({ score }: PlayerView) => score?.total ?? 0;

/** Everything the count shows at one moment. */
export function countAt(seconds: number, scores: Array<Record<ScoreGroup, number>>): Frame {
  const share = Object.fromEntries(
    scoreGroups.map((group, index) => {
      const isLast = index === scoreGroups.length - 1;
      const since = seconds - (isLast ? count.last : count.first + index * count.group);
      const progress = Math.min(1, Math.max(0, since / (isLast ? COUNTING_LAST : COUNTING)));
      return [group, 1 - (1 - progress) ** 2];
    })
  ) as Frame["share"];
  const totals = scores.map((groups) => Math.round(scoreGroups.reduce((sum, group) => sum + groups[group] * share[group], 0)));
  if (seconds < count.first) {
    return { phase: "opening", group: null, totals, share };
  }
  if (seconds < count.pause) {
    return { phase: "group", group: scoreGroups[Math.floor((seconds - count.first) / count.group)], totals, share };
  }
  if (seconds < count.last) {
    return { phase: "pause", group: null, totals, share };
  }
  if (seconds < count.winner) {
    return { phase: "group", group: scoreGroups[scoreGroups.length - 1], totals, share };
  }
  return { phase: seconds < count.table ? "winner" : "table", group: null, totals, share };
}

/** The best first; whoever is level keeps the order of the seats. */
export const ranked = (players: PlayerView[]) => [...players].sort((a, b) => totalOf(b) - totalOf(a));

export function winnersOf(players: PlayerView[]): PlayerView[] {
  const best = Math.max(...players.map(totalOf));
  return players.filter((player) => totalOf(player) === best);
}

export function verdict(players: PlayerView[]): { title: string; lead: string } {
  const winners = winnersOf(players);
  const names = winners.map(({ name }) => name);
  const points = `${totalOf(winners[0])} point${totalOf(winners[0]) === 1 ? "" : "s"}`;
  if (names.length > 1) {
    return { title: `${names.slice(0, -1).join(", ")} and ${names.at(-1)} win`, lead: `${points} each` };
  }
  const second = ranked(players)[1];
  return { title: `${names[0]} wins`, lead: second ? `${points}, ${totalOf(winners[0]) - totalOf(second)} ahead of ${second.name}` : points };
}

const keyOf = (inviteCode: string) => `forest-shuffle:counted:${inviteCode}`;
/** Without storage the count simply plays again. */
export function wasCounted(inviteCode: string): boolean {
  try {
    return localStorage.getItem(keyOf(inviteCode)) !== null;
  } catch {
    return false;
  }
}
export function rememberCount(inviteCode: string) {
  try {
    localStorage.setItem(keyOf(inviteCode), "1");
  } catch {
    // Private windows may refuse.
  }
}
