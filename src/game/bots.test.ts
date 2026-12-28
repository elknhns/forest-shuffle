import { expect, it } from "vitest";

import { pickBot } from "./bots";

it("picks a name and a picture that nobody at the table has", () => {
  const seated = [{ name: "Ana", avatarCard: "birch" as const }];
  for (let seat = 1; seat < 5; seat += 1) {
    seated.push(pickBot(seated, () => 0) as (typeof seated)[number]);
  }
  expect(new Set(seated.map(({ name }) => name)).size).toBe(5);
  expect(new Set(seated.map(({ avatarCard }) => avatarCard)).size).toBe(5);
});
