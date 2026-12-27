import { randomUUID } from "node:crypto";

import type { AvatarCardId } from "../avatar/cards";

/** A guest has neither an email address nor a password. */
export type AuthUser = {
  id: string;
  email: string | null;
  displayName: string;
  avatarCard: AvatarCardId;
  passwordHash: string | null;
};

export type Credentials = { email: string; displayName: string; passwordHash: string };

export type AuthSession = {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
};

export interface AuthStore {
  createUser(input: Omit<AuthUser, "id">): Promise<AuthUser>;
  /** Turns a guest into a registered user, or returns null when there is no such guest. */
  registerGuest(id: string, credentials: Credentials): Promise<AuthUser | null>;
  /** Hands the rooms of a guest to a registered user. */
  adoptGuest(guestId: string, userId: string): Promise<void>;
  rename(id: string, displayName: string): Promise<void>;
  createSession(session: AuthSession): Promise<void>;
  deleteSession(tokenHash: string): Promise<void>;
  findSession(tokenHash: string): Promise<AuthSession | null>;
  findUserByEmail(email: string): Promise<AuthUser | null>;
  findUserById(id: string): Promise<AuthUser | null>;
}

export class InMemoryAuthStore implements AuthStore {
  private readonly usersByEmail = new Map<string, AuthUser>();
  private readonly usersById = new Map<string, AuthUser>();
  private readonly sessions = new Map<string, AuthSession>();

  async createUser(input: Omit<AuthUser, "id">): Promise<AuthUser> {
    const user = { id: randomUUID(), ...input };
    this.save(user);
    return { ...user };
  }

  async registerGuest(id: string, credentials: Credentials): Promise<AuthUser | null> {
    const guest = this.usersById.get(id);
    if (!guest || guest.email !== null) {
      return null;
    }
    const user = { ...guest, ...credentials };
    this.save(user);
    return { ...user };
  }

  // Rooms live in the table store, so there is nothing to hand over here.
  async adoptGuest(): Promise<void> {}

  async rename(id: string, displayName: string): Promise<void> {
    const user = this.usersById.get(id);
    if (user) {
      this.save({ ...user, displayName });
    }
  }

  private save(user: AuthUser): void {
    this.usersById.set(user.id, user);
    if (user.email !== null) {
      this.usersByEmail.set(user.email, user);
    }
  }

  async createSession(session: AuthSession): Promise<void> {
    this.sessions.set(session.tokenHash, { ...session });
  }

  async deleteSession(tokenHash: string): Promise<void> {
    this.sessions.delete(tokenHash);
  }

  async findSession(tokenHash: string): Promise<AuthSession | null> {
    const session = this.sessions.get(tokenHash);
    return session ? { ...session } : null;
  }

  async findUserByEmail(email: string): Promise<AuthUser | null> {
    const user = this.usersByEmail.get(email);
    return user ? { ...user } : null;
  }

  async findUserById(id: string): Promise<AuthUser | null> {
    const user = this.usersById.get(id);
    return user ? { ...user } : null;
  }
}
