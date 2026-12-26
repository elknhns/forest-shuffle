import type { TreeSpecies } from "./cards";

/**
 * Preselects payment cards for the player, who can still change them.
 *
 * `hand` excludes the card being played, `cost` is how many cards to return, and
 * `symbol` is the tree symbol every payment card must show to earn the bonus.
 * An empty list means "no suggestion": the player picks the payment by hand.
 */
export function suggestPayment(hand: string[], cost: number, symbol: TreeSpecies | null): string[] {
  // TODO(human): choose which `cost` cards the player would miss the least.
  void hand;
  void cost;
  void symbol;
  return [];
}
