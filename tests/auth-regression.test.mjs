import test from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword } from "../src/lib/password.js";
import {
  createSessionRecord,
  deleteSessionRecord,
} from "../src/lib/session-store.js";

test("preserves email/password hashing and rejects OAuth-only passwords", async () => {
  const password = "ExistingPassword123";
  const hash = await hashPassword(password);

  assert.equal(await verifyPassword(password, hash), true);
  assert.equal(await verifyPassword("wrong-password", hash), false);
  assert.equal(await verifyPassword(password, null), false);
});

test("rotates the previous session record when creating an authenticated session", async () => {
  const records = [{ tokenHash: "old-hash", userId: "user-1" }];
  const database = {
    $transaction: (callback) =>
      callback({
        session: {
          deleteMany: async ({ where }) => {
            const index = records.findIndex(
              (record) => record.tokenHash === where.tokenHash,
            );
            if (index >= 0) records.splice(index, 1);
          },
          create: async ({ data }) => records.push(data),
        },
      }),
  };
  const expiresAt = new Date("2026-11-22T12:00:00.000Z");

  await createSessionRecord(database, {
    previousTokenHash: "old-hash",
    tokenHash: "new-hash",
    userId: "user-2",
    expiresAt,
  });

  assert.deepEqual(records, [
    { tokenHash: "new-hash", userId: "user-2", expiresAt },
  ]);
});

test("logout deletes only the matching server-side session", async () => {
  const records = [
    { tokenHash: "current-hash" },
    { tokenHash: "another-session" },
  ];
  const database = {
    session: {
      deleteMany: async ({ where }) => {
        const index = records.findIndex(
          (record) => record.tokenHash === where.tokenHash,
        );
        if (index >= 0) records.splice(index, 1);
      },
    },
  };

  await deleteSessionRecord(database, "current-hash");

  assert.deepEqual(records, [{ tokenHash: "another-session" }]);
});
