import { expect, it } from "vitest";

import { timeLeft } from "./turn-clock";

it.each([[0, "0:00"], [59, "0:59"], [61, "1:01"], [3_700, "1 h 1 min"], [86_400, "1 d 0 h"], [259_199, "2 d 23 h"]])("shows %i seconds as %s", (seconds, text) => {
  expect(timeLeft(seconds)).toBe(text);
});
