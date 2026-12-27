import { createHash, randomBytes } from "node:crypto";

import { avatarCardLabel, pickAvatarCard } from "../avatar/cards";
import { hashPassword, verifyPassword } from "./password";
import type { AuthStore, AuthUser } from "./store";

const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;

export type SignedInUser = Pick<AuthUser, "id" | "displayName" | "avatarCard"> & { isGuest: boolean };

const guestMoods = ["Mossy", "Quiet", "Curious", "Sleepy", "Brave", "Misty", "Gentle", "Swift"];

type Credentials = {
  email: string;
  password: string;
};

type Registration = Credentials & {
  displayName: string;
};

export class AuthService {
  constructor(private readonly store: AuthStore) {}

  /** A guest who registers keeps their rooms. */
  async register(input: Registration, guestToken?: string): Promise<{ user: SignedInUser; sessionToken: string }> {
    const email = normalizeEmail(input.email);
    const displayName = normalizeDisplayName(input.displayName);
    validatePassword(input.password);

    if (await this.store.findUserByEmail(email)) {
      throw new Error("An account with that email already exists");
    }

    const credentials = { email, displayName, passwordHash: await hashPassword(input.password) };
    const guest = await this.currentUser(guestToken);
    const user =
      (guest?.isGuest ? await this.store.registerGuest(guest.id, credentials) : null) ??
      (await this.store.createUser({ ...credentials, avatarCard: pickAvatarCard() }));

    return this.createSession(user);
  }

  /** The rooms somebody made as a guest move to the account they sign in to. */
  async login(input: Credentials, guestToken?: string): Promise<{ user: SignedInUser; sessionToken: string }> {
    const user = await this.store.findUserByEmail(normalizeEmail(input.email));

    if (!user?.passwordHash || !(await verifyPassword(input.password, user.passwordHash))) {
      throw new Error("Invalid email or password");
    }

    const guest = await this.currentUser(guestToken);
    if (guest?.isGuest) {
      await this.store.adoptGuest(guest.id, user.id);
    }
    return this.createSession(user);
  }

  /** Lets somebody play without an account. They can change the name that is made up for them. */
  async createGuest(random: () => number = Math.random): Promise<{ user: SignedInUser; sessionToken: string }> {
    const avatarCard = pickAvatarCard(random);
    const mood = guestMoods[Math.min(guestMoods.length - 1, Math.floor(random() * guestMoods.length))];
    const guest = await this.store.createUser({ email: null, passwordHash: null, avatarCard, displayName: `${mood} ${avatarCardLabel(avatarCard)}` });
    return this.createSession(guest);
  }

  async rename(userId: string, displayName: string): Promise<string> {
    const name = normalizeDisplayName(displayName);
    await this.store.rename(userId, name);
    return name;
  }

  async signOut(sessionToken: string | undefined): Promise<void> {
    if (sessionToken) {
      await this.store.deleteSession(hashToken(sessionToken));
    }
  }

  async currentUser(sessionToken: string | undefined): Promise<SignedInUser | null> {
    if (!sessionToken) {
      return null;
    }

    const session = await this.store.findSession(hashToken(sessionToken));
    if (!session || session.expiresAt <= new Date()) {
      return null;
    }

    const user = await this.store.findUserById(session.userId);
    return user ? publicUser(user) : null;
  }

  private async createSession(user: AuthUser): Promise<{ user: SignedInUser; sessionToken: string }> {
    const sessionToken = randomBytes(32).toString("base64url");
    await this.store.createSession({
      userId: user.id,
      tokenHash: hashToken(sessionToken),
      expiresAt: new Date(Date.now() + SESSION_DURATION_MS)
    });

    return { user: publicUser(user), sessionToken };
  }
}

function normalizeEmail(email: string): string {
  const normalizedEmail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error("Enter a valid email address");
  }
  return normalizedEmail;
}

function normalizeDisplayName(displayName: string): string {
  const normalizedDisplayName = displayName.trim();
  if (normalizedDisplayName.length < 2 || normalizedDisplayName.length > 40) {
    throw new Error("Display name must be between 2 and 40 characters");
  }
  return normalizedDisplayName;
}

function validatePassword(password: string): void {
  if (password.length < 12) {
    throw new Error("Password must be at least 12 characters");
  }
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function publicUser(user: AuthUser): SignedInUser {
  return {
    id: user.id,
    displayName: user.displayName,
    avatarCard: user.avatarCard,
    isGuest: user.email === null
  };
}
