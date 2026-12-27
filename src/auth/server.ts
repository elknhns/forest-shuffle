import { cookies } from "next/headers";

import { sessionCookieOptions } from "./cookie-options";
import { createPostgresAuthStore } from "./postgres-store";
import { AuthService, type SignedInUser } from "./service";
import { SESSION_COOKIE } from "./session";

let service: AuthService | undefined;

export function getAuthService(): AuthService {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL must be configured before authentication can be used");
  }

  service ??= new AuthService(createPostgresAuthStore(databaseUrl));
  return service;
}

export async function getCurrentUser(): Promise<SignedInUser | null> {
  // First of all, because this is what tells Next.js that a page differs per visitor and cannot be made during the build.
  const cookieStore = await cookies();
  if (!process.env.DATABASE_URL) {
    return null;
  }

  return getAuthService().currentUser(cookieStore.get(SESSION_COOKIE)?.value);
}

/** For server actions: whoever plays without an account becomes a guest the first time they need an identity. */
export async function getOrCreateUser(): Promise<SignedInUser> {
  const known = await getCurrentUser();
  if (known) {
    return known;
  }

  const { user, sessionToken } = await getAuthService().createGuest();
  (await cookies()).set(SESSION_COOKIE, sessionToken, sessionCookieOptions(process.env.NODE_ENV === "production"));
  return user;
}

export async function signOut(): Promise<void> {
  const cookieStore = await cookies();
  await getAuthService().signOut(cookieStore.get(SESSION_COOKIE)?.value);
  cookieStore.delete(SESSION_COOKIE);
}
