import { avatarCards, type AvatarCardId } from "../avatar/cards";

/** More than there are seats for bots, so a room never needs one twice. */
export const botNames = ["Bramble", "Thistle", "Acorn", "Juniper", "Hazel", "Fern", "Clover", "Sorrel"] as const;

type Seated = { name: string; avatarCard: AvatarCardId };

/** Somebody who can be told apart from everybody at the table. */
export function pickBot(seated: Seated[], random: (limit: number) => number): Seated {
  const names = botNames.filter((name) => !seated.some((player) => player.name === name));
  const cards = avatarCards.map(({ id }) => id).filter((id) => !seated.some((player) => player.avatarCard === id));
  return { name: names[random(names.length)], avatarCard: cards[random(cards.length)] };
}
