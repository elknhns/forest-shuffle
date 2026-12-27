import { describe, expect, it, vi } from "vitest";

import { InMemoryAuthStore } from "./store";
import { AuthService } from "./service";

describe("authentication service", () => {
  it("registers a user and creates a session", async () => {
    const store = new InMemoryAuthStore();
    const service = new AuthService(store);

    const result = await service.register({
      email: "Moss@Example.com",
      displayName: "Moss",
      password: "maple-syrup-42"
    });

    expect(result.user).toMatchObject({ isGuest: false, displayName: "Moss" });
    await expect(service.currentUser(result.sessionToken)).resolves.toEqual(result.user);
  });

  it("assigns a preset card avatar when a user first registers", async () => {
    const service = new AuthService(new InMemoryAuthStore());

    const result = await service.register({
      email: "fern@example.com",
      displayName: "Fern",
      password: "maple-syrup-42"
    });

    expect(["birch", "roe-deer", "european-hare", "oak", "red-fox", "tawny-owl"]).toContain(
      (result.user as { avatarCard?: unknown }).avatarCard
    );
    await expect(service.currentUser(result.sessionToken)).resolves.toEqual(result.user);
  });

  it("does not create a second account for an email address", async () => {
    const service = new AuthService(new InMemoryAuthStore());
    const input = { email: "moss@example.com", displayName: "Moss", password: "maple-syrup-42" };

    await service.register(input);

    await expect(service.register(input)).rejects.toThrow("An account with that email already exists");
  });

  it("signs in an existing user with the correct password", async () => {
    const service = new AuthService(new InMemoryAuthStore());
    const registration = await service.register({
      email: "moss@example.com",
      displayName: "Moss",
      password: "maple-syrup-42"
    });

    const login = await service.login({ email: "moss@example.com", password: "maple-syrup-42" });

    expect(login.user).toEqual(registration.user);
    await expect(service.currentUser(login.sessionToken)).resolves.toEqual(registration.user);
  });

  it("lets a guest play at once and keep their identity when they register", async () => {
    const service = new AuthService(new InMemoryAuthStore());
    const guest = await service.createGuest(() => 0);
    expect(guest.user).toMatchObject({ displayName: "Mossy Birch", isGuest: true });
    await service.rename(guest.user.id, " Fern ");
    expect((await service.currentUser(guest.sessionToken))?.displayName).toBe("Fern");

    const input = { email: "fern@example.com", displayName: "Fern", password: "maple-syrup-42" };
    const registered = await service.register(input, guest.sessionToken);
    expect(registered.user).toMatchObject({ id: guest.user.id, isGuest: false });
    expect((await service.login(input)).user.id).toBe(guest.user.id);
  });

  it("hands a guest's rooms to the account they sign in to", async () => {
    const store = new InMemoryAuthStore();
    const adopt = vi.spyOn(store, "adoptGuest");
    const service = new AuthService(store);
    const input = { email: "moss@example.com", displayName: "Moss", password: "maple-syrup-42" };
    const { user, sessionToken } = await service.register(input);
    const guest = await service.createGuest();

    await service.login(input, sessionToken);
    expect(adopt).not.toHaveBeenCalled();
    await service.login(input, guest.sessionToken);
    expect(adopt).toHaveBeenCalledWith(guest.user.id, user.id);
  });

  it("ends a session on signing out", async () => {
    const service = new AuthService(new InMemoryAuthStore());
    const { sessionToken } = await service.createGuest();
    await service.signOut(sessionToken);
    await expect(service.currentUser(sessionToken)).resolves.toBeNull();
  });

  it("does not sign in an account with the wrong password", async () => {
    const service = new AuthService(new InMemoryAuthStore());
    await service.register({
      email: "moss@example.com",
      displayName: "Moss",
      password: "maple-syrup-42"
    });

    await expect(
      service.login({ email: "moss@example.com", password: "wrong-password" })
    ).rejects.toThrow("Invalid email or password");
  });
});
