import { hash } from "./hash";

/** Every tree has two bare branches; the second one points almost the other way, so one of them is always near the front. */
export const SECOND_BRANCH = 2.85;
/** Whichever branch is nearer to the front stays within this of it, clear of the animals to the left and right. */
const MOST_ASIDE = 1.05;

/** How far a tree is turned around its trunk. It belongs to the tree, so every player sees the same. */
export function turnOf(id: string, [x, , z]: readonly [number, number, number], isSapling: boolean): number {
  const seed = [...id].reduce((sum, character) => (sum * 31 + character.charCodeAt(0)) % 997, 7);
  const aside = (hash(seed + x * 1.7, z * 2.3 + 5) * 2 - 1) * MOST_ASIDE;
  // A sapling has a single twig; any other tree may just as well show its second branch.
  return !isSapling && hash(z * 3.1 + 2, seed + x) > 0.5 ? aside - SECOND_BRANCH : aside;
}

/** Where the branch is on which birds and butterflies sit: 0 is the front, where the player looks from. */
export function perchOf(turn: number, isSapling: boolean): number {
  const branches = isSapling ? [turn] : [turn, turn + SECOND_BRANCH];
  const best = branches.reduce((front, branch) => (Math.cos(branch) > Math.cos(front) ? branch : front));
  return Math.atan2(Math.sin(best), Math.cos(best));
}
