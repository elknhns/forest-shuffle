// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { connectionAfter, fetchWithin, useConnection } from "./use-connection";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the connection to the table", () => {
  it("is judged by how long the table has been silent", () => {
    expect([0, 7000, 15_000].map((silence) => connectionAfter(silence, true))).toEqual(["good", "weak", "lost"]);
    expect(connectionAfter(0, false)).toBe("lost");
  });

  it("is good again with the first answer", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useConnection(true));
    act(() => void vi.advanceTimersByTime(16_000));
    expect(result.current.connection).toBe("lost");
    act(() => result.current.heard());
    expect(result.current.connection).toBe("good");
  });

  it("does not matter while nobody listens", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useConnection(false));
    act(() => void vi.advanceTimersByTime(60_000));
    expect(result.current.connection).toBe("good");
  });

  it("gives up on an answer that takes forever", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", (_url: string, { signal }: RequestInit) => new Promise((_, reject) => signal!.addEventListener("abort", () => reject(new Error("aborted")))));
    const answer = expect(fetchWithin(5000, "/state")).rejects.toThrow("aborted");
    await vi.advanceTimersByTimeAsync(5000);
    await answer;
  });
});
