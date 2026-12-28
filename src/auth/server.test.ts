import { cookies } from "next/headers";
import { afterEach, expect, it, vi } from "vitest";

import { getCurrentUser } from "./server";

vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ get: () => undefined })) }));
afterEach(() => vi.unstubAllEnvs());

it("reads the cookies even without a database, so no page is built once for everybody", async () => {
  vi.stubEnv("DATABASE_URL", "");
  expect(await getCurrentUser()).toBeNull();
  expect(cookies).toHaveBeenCalled();
});
