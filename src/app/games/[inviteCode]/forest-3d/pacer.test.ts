import { describe, expect, it } from "vitest";

import { createAutoLevel, createPacer } from "./pacer";

describe("the pace of the picture", () => {
  it.each([[60, 60, 60], [120, 60, 60], [90, 60, 60], [60, 30, 30], [120, null, 120]] as const)("on a %s Hz screen with limit %s draws about %s a second", (screen, limit, expected) => {
    const pacer = createPacer();
    pacer.limit(limit);
    let drawn = 0;
    for (let turn = 0; turn < screen * 10; turn++) {
      const jitter = ((turn * 7) % 11) / 10 - 0.5;
      drawn += pacer.isDue((turn * 1000) / screen + jitter) ? 1 : 0;
    }
    expect(Math.abs(drawn / 10 - expected)).toBeLessThan(2);
    expect(Math.abs(pacer.rate() - expected)).toBeLessThan(2);
  });

  it("does not hurry after a pause", () => {
    const pacer = createPacer();
    pacer.limit(30);
    pacer.isDue(0);
    expect(pacer.isDue(5000)).toBe(true);
    expect(pacer.isDue(5016)).toBe(false);
    expect(pacer.isDue(5033)).toBe(true);
  });
});

describe("the automatic level", () => {
  function auto(start: "medium" | "high" = "high") {
    const level = createAutoLevel(start);
    let now = 0;
    return {
      isStruggling: level.isStruggling,
      run(seconds: number, rate: number, calm = true) {
        let current = "";
        for (let second = 0; second < seconds; second++) {
          now += 1000;
          current = level.measure(rate, 60, now, calm);
        }
        return current;
      }
    };
  }

  it("goes down one level after three slow seconds", () => {
    const level = auto();
    expect(level.run(2, 40)).toBe("high");
    expect(level.run(1, 40)).toBe("medium");
  });

  it("ignores a single slow second", () => {
    const level = auto();
    for (let time = 0; time < 5; time++) {
      level.run(2, 40);
      expect(level.run(1, 58)).toBe("high");
    }
  });

  it("goes up again after twenty smooth seconds, but never above where it started", () => {
    const level = auto("medium");
    level.run(3, 40);
    expect(level.run(15, 60)).toBe("low");
    expect(level.run(10, 60)).toBe("medium");
    expect(level.run(60, 60)).toBe("medium");
  });

  it("stays down once going up failed", () => {
    const level = auto();
    level.run(3, 40);
    expect(level.run(25, 60)).toBe("high");
    expect(level.run(6, 40)).toBe("medium");
    expect(level.run(90, 60)).toBe("medium");
  });

  it("does not judge while models load or a scene is watched, nor right after", () => {
    const level = auto();
    expect(level.run(20, 10, false)).toBe("high");
    expect(level.run(3, 10)).toBe("high");
    expect(level.run(2, 10)).toBe("medium");
  });

  it("says so when even the lowest level is slow", () => {
    const level = auto("medium");
    level.run(3, 20);
    expect(level.isStruggling()).toBe(false);
    level.run(6, 20);
    expect(level.isStruggling()).toBe(true);
    level.run(1, 60);
    expect(level.isStruggling()).toBe(false);
  });
});
