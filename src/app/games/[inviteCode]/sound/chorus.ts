import type { SpeciesId } from "../../../../game/engine/cards";
import { voices } from "./voices";

export type Singer = { id: string; species: SpeciesId };
export type Call<S extends Singer> = { singer: S; /** On the clock of `advance`, in seconds. */ at: number };

/** How much less likely every further answer in a row is. */
const TIRING = 0.68;
/** Somebody else of the choir answers less often than one of its own kind. */
const COUSIN = 0.3;
/** Seconds of rest after a call before the same animal answers again. */
const REST = 3.5;
/** The forest never gets louder than so many calls within so many seconds. */
const CROWDED = { calls: 5, seconds: 8 };
const GAP = 0.22;

type Member<S> = { singer: S; next: number; last: number; /** How many answers led to its next call. */ depth: number };

/**
 * Decides who calls when. An animal alone calls now and then. Among others of its kind each call may be answered, and that answer again,
 * so that a full forest calls back and forth and falls silent in between.
 */
export function createChorus<S extends Singer>(random: () => number = Math.random) {
  let members = new Map<string, Member<S>>();
  let recent: number[] = [];
  /** 1 in autumn; larger when winter makes everybody quieter. */
  let hush = 1;
  const between = (low: number, high: number) => low + (high - low) * random();
  const alone = ({ species }: Singer) => {
    const [least, most] = voices[species]!.pause;
    return between(least, most) * hush;
  };

  function answer(caller: Member<S>, at: number) {
    const own = voices[caller.singer.species]!;
    for (const other of members.values()) {
      const theirs = voices[other.singer.species]!;
      const kinship = other.singer.species === caller.singer.species ? 1 : theirs.choir === own.choir ? COUSIN : 0;
      const when = at + own.lasts * between(0.55, 1) + between(0.15, 1.2);
      if (other !== caller && when < other.next && when - other.last > REST && random() < (kinship * theirs.answers * TIRING ** caller.depth) / Math.sqrt(hush)) {
        other.next = when;
        other.depth = caller.depth + 1;
      }
    }
  }

  return {
    /** Who can be heard from now on. Whoever was there already keeps its turn. */
    gather(singers: S[], now: number) {
      members = new Map(
        singers.filter(({ species }) => voices[species]).map((singer) => {
          const known = members.get(singer.id);
          return [singer.id, known ? { ...known, singer } : { singer, next: now + alone(singer) * between(0.1, 1), last: -Infinity, depth: 0 }];
        })
      );
    },
    quieten(factor: number) {
      hush = factor;
    },
    /** It has just been heard for another reason, so it does not call again at once, but others may answer. */
    heard(id: string, at: number) {
      const member = members.get(id);
      if (member) {
        Object.assign(member, { last: at, next: at + alone(member.singer), depth: 0 });
        answer(member, at);
      }
    },
    /** Every call before `until`, in order. */
    advance(until: number): Array<Call<S>> {
      const calls: Array<Call<S>> = [];
      for (;;) {
        const member = [...members.values()].reduce<Member<S> | null>((first, other) => (!first || other.next < first.next ? other : first), null);
        if (!member || member.next >= until) {
          return calls;
        }
        const at = member.next;
        recent = recent.filter((other) => at - other < CROWDED.seconds);
        if (recent.length >= CROWDED.calls) {
          Object.assign(member, { next: at + between(3, 9), depth: 0 });
          continue;
        }
        const latest = recent[recent.length - 1] ?? -Infinity;
        if (at - latest < GAP) {
          member.next = latest + GAP + 0.01;
          continue;
        }
        recent.push(at);
        calls.push({ singer: member.singer, at });
        answer(member, at);
        Object.assign(member, { last: at, next: at + alone(member.singer), depth: 0 });
      }
    }
  };
}
