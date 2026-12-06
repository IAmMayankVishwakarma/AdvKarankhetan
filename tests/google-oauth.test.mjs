import test from "node:test";
import assert from "node:assert/strict";
import {
  getVerifiedGoogleIdentity,
  isValidOAuthState,
  resolveGoogleUser,
} from "../src/lib/google-oauth.js";

const now = Date.parse("2026-11-15T12:00:00.000Z");
const clientId = "test-google-client";

function validClaims(overrides = {}) {
  return {
    iss: "https://accounts.google.com",
    aud: clientId,
    exp: Math.floor(now / 1000) + 60,
    sub: "google-account-123",
    email: "Person@example.com",
    email_verified: true,
    name: "Person Example",
    ...overrides,
  };
}

function makeDatabase(initialUsers = []) {
  const users = [...initialUsers];
  const accounts = [];

  function findLinkedAccount(providerAccountId) {
    const account = accounts.find(
      (candidate) =>
        candidate.provider === "google" &&
        candidate.providerAccountId === providerAccountId,
    );
    if (!account) return null;
    return {
      user: users.find((user) => user.id === account.userId),
    };
  }

  const userDelegate = {
    findFirst: async ({ where }) =>
      users.find(
        (user) =>
          user.email.toLowerCase() === where.email.equals.toLowerCase(),
      ) ?? null,
    create: async ({ data }) => {
      if (
        users.some(
          (user) => user.email.toLowerCase() === data.email.toLowerCase(),
        ) ||
        accounts.some(
          (account) =>
            account.provider === "google" &&
            account.providerAccountId ===
              data.oauthAccounts.create.providerAccountId,
        )
      ) {
        const error = new Error("Unique constraint");
        error.code = "P2002";
        throw error;
      }

      const user = {
        id: `user-${users.length + 1}`,
        name: data.name,
        email: data.email,
        role: data.role,
        status: "ACTIVE",
        blockedAt: null,
      };
      users.push(user);
      accounts.push({
        provider: data.oauthAccounts.create.provider,
        providerAccountId:
          data.oauthAccounts.create.providerAccountId,
        userId: user.id,
      });
      return user;
    },
  };

  return {
    users,
    accounts,
    oAuthAccount: {
      findUnique: async ({ where }) =>
        findLinkedAccount(
          where.provider_providerAccountId.providerAccountId,
        ),
    },
    $transaction: (callback) => callback({ user: userDelegate }),
  };
}

test("validates verified Google identity claims and normalizes email", () => {
  assert.deepEqual(
    getVerifiedGoogleIdentity(validClaims(), { clientId, now }),
    {
      providerAccountId: "google-account-123",
      email: "person@example.com",
      name: "Person Example",
    },
  );
});

test("rejects unverified email, expired token, and mismatched issuer or audience", () => {
  assert.throws(() =>
    getVerifiedGoogleIdentity(
      validClaims({ email_verified: false }),
      { clientId, now },
    ),
  );
  assert.throws(() =>
    getVerifiedGoogleIdentity(
      validClaims({ exp: Math.floor(now / 1000) }),
      { clientId, now },
    ),
  );
  assert.throws(() =>
    getVerifiedGoogleIdentity(
      validClaims({ iss: "https://attacker.example" }),
      { clientId, now },
    ),
  );
  assert.throws(() =>
    getVerifiedGoogleIdentity(
      validClaims({ aud: "another-client" }),
      { clientId, now },
    ),
  );
});

test("requires an exact OAuth state match", () => {
  assert.equal(isValidOAuthState("random-state", "random-state"), true);
  assert.equal(isValidOAuthState("different-state", "random-state"), false);
  assert.equal(isValidOAuthState(null, "random-state"), false);
  assert.equal(isValidOAuthState("random-state", undefined), false);
});

test("creates a USER account once under duplicate Google login attempts", async () => {
  const database = makeDatabase();
  const identity = getVerifiedGoogleIdentity(validClaims(), { clientId, now });

  const [firstLogin, repeatedLogin] = await Promise.all([
    resolveGoogleUser(database, identity),
    resolveGoogleUser(database, identity),
  ]);

  assert.equal(firstLogin.id, repeatedLogin.id);
  assert.equal(firstLogin.role, "USER");
  assert.equal(database.users.length, 1);
  assert.equal(database.accounts.length, 1);
});

test("does not link a matching existing password account", async () => {
  const database = makeDatabase([
    {
      id: "existing-user",
      name: "Existing Account",
      email: "PERSON@example.com",
      role: "USER",
      status: "ACTIVE",
      blockedAt: null,
    },
  ]);
  const identity = getVerifiedGoogleIdentity(validClaims(), { clientId, now });

  assert.equal(await resolveGoogleUser(database, identity), null);
  assert.equal(database.users.length, 1);
  assert.equal(database.accounts.length, 0);

  const adminDatabase = makeDatabase([
    {
      id: "existing-admin",
      name: "Existing Admin",
      email: identity.email,
      role: "ADMIN",
      status: "ACTIVE",
      blockedAt: null,
    },
  ]);
  assert.equal(await resolveGoogleUser(adminDatabase, identity), null);
  assert.equal(adminDatabase.accounts.length, 0);
});

test("rejects linked banned or blocked users and preserves linked admin roles", async () => {
  const identity = getVerifiedGoogleIdentity(validClaims(), { clientId, now });
  const banned = makeDatabase([
    {
      id: "banned-user",
      name: "Banned User",
      email: identity.email,
      role: "USER",
      status: "BANNED",
      blockedAt: new Date(),
    },
  ]);
  banned.accounts.push({
    provider: "google",
    providerAccountId: identity.providerAccountId,
    userId: "banned-user",
  });
  assert.equal(await resolveGoogleUser(banned, identity), null);

  const blocked = makeDatabase([
    {
      id: "blocked-user",
      name: "Blocked User",
      email: identity.email,
      role: "USER",
      status: "ACTIVE",
      blockedAt: new Date(),
    },
  ]);
  blocked.accounts.push({
    provider: "google",
    providerAccountId: identity.providerAccountId,
    userId: "blocked-user",
  });
  assert.equal(await resolveGoogleUser(blocked, identity), null);

  const admin = makeDatabase([
    {
      id: "existing-admin",
      name: "Existing Admin",
      email: identity.email,
      role: "ADMIN",
      status: "ACTIVE",
      blockedAt: null,
    },
  ]);
  admin.accounts.push({
    provider: "google",
    providerAccountId: identity.providerAccountId,
    userId: "existing-admin",
  });
  assert.equal((await resolveGoogleUser(admin, identity)).role, "ADMIN");
  assert.equal(admin.users[0].role, "ADMIN");
});
