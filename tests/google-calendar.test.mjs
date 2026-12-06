import assert from "node:assert/strict";
import test from "node:test";
import {
  buildGoogleCalendarEvent,
  decryptGoogleCalendarRefreshToken,
  encryptGoogleCalendarRefreshToken,
  getGoogleCalendarEventId,
  getVerifiedCalendarGoogleIdentity,
  isGoogleCalendarAccountMatch,
  syncGoogleCalendarBooking,
} from "../src/lib/google-calendar.js";

const originalEncryptionKey =
  process.env.GOOGLE_CALENDAR_TOKEN_ENCRYPTION_KEY;
const originalClientId = process.env.GOOGLE_CLIENT_ID;
const originalCalendarId = process.env.GOOGLE_CALENDAR_ID;
process.env.GOOGLE_CALENDAR_TOKEN_ENCRYPTION_KEY =
  Buffer.alloc(32, 7).toString("base64");
process.env.GOOGLE_CLIENT_ID = "test-client-id";
process.env.GOOGLE_CALENDAR_ID = "itblustorkdigital@gmail.com";

test.after(() => {
  if (originalEncryptionKey === undefined) {
    delete process.env.GOOGLE_CALENDAR_TOKEN_ENCRYPTION_KEY;
  } else {
    process.env.GOOGLE_CALENDAR_TOKEN_ENCRYPTION_KEY = originalEncryptionKey;
  }
  if (originalClientId === undefined) {
    delete process.env.GOOGLE_CLIENT_ID;
  } else {
    process.env.GOOGLE_CLIENT_ID = originalClientId;
  }
  if (originalCalendarId === undefined) {
    delete process.env.GOOGLE_CALENDAR_ID;
  } else {
    process.env.GOOGLE_CALENDAR_ID = originalCalendarId;
  }
});

function makeBooking(overrides = {}) {
  return {
    id: "booking-123",
    status: "CONFIRMED",
    startsAt: new Date("2026-12-10T04:30:00.000Z"),
    endsAt: new Date("2026-12-10T05:30:00.000Z"),
    timeZone: "Asia/Kolkata",
    googleCalendarEventId: null,
    service: { name: "Consultation" },
    user: { name: "Booking Customer", email: "customer@example.com" },
    ...overrides,
  };
}

function makeDatabase(booking) {
  return {
    booking: {
      findUnique: async () => structuredClone(booking),
      update: async ({ data }) => {
        Object.assign(booking, data);
        return booking;
      },
    },
    businessSetting: {
      findUnique: async () => ({
        googleCalendarAccountEmail: "itblustorkdigital@gmail.com",
        googleCalendarRefreshTokenEncrypted: "encrypted-token",
      }),
    },
  };
}

test("encrypts refresh tokens with authenticated encryption", () => {
  const encrypted = encryptGoogleCalendarRefreshToken("refresh-token-value");
  assert.notEqual(encrypted, "refresh-token-value");
  assert.equal(decryptGoogleCalendarRefreshToken(encrypted), "refresh-token-value");
  const parts = encrypted.split(".");
  const ciphertext = Buffer.from(parts[2], "base64url");
  ciphertext[0] ^= 1;
  parts[2] = ciphertext.toString("base64url");
  assert.throws(() => decryptGoogleCalendarRefreshToken(parts.join(".")));
});

test("builds a private attendee event with a stable supported event ID", () => {
  const booking = makeBooking();
  const first = buildGoogleCalendarEvent(booking);
  const second = buildGoogleCalendarEvent(booking);

  assert.equal(first.id, second.id);
  assert.equal(first.id, getGoogleCalendarEventId(booking.id));
  assert.match(first.id, /^b[a-f0-9]{64}$/);
  assert.deepEqual(first.attendees, [
    { email: "customer@example.com", displayName: "Booking Customer" },
  ]);
  assert.equal(first.visibility, "private");
  assert.equal(first.start.timeZone, "Asia/Kolkata");
  assert.equal(first.start.dateTime, booking.startsAt.toISOString());
  assert.equal("calendarId" in first, false);
});

test("accepts only a verified Google identity for the configured client", () => {
  const claims = {
    iss: "https://accounts.google.com",
    aud: "test-client-id",
    exp: Math.floor(Date.now() / 1000) + 60,
    sub: "google-account-id",
    email: "owner@example.com",
    email_verified: true,
  };

  assert.deepEqual(getVerifiedCalendarGoogleIdentity(claims), {
    email: "owner@example.com",
  });
  assert.throws(() =>
    getVerifiedCalendarGoogleIdentity({ ...claims, email_verified: false }),
  );
  assert.equal(
    isGoogleCalendarAccountMatch("Owner@example.com", "owner@example.com"),
    true,
  );
  assert.equal(
    isGoogleCalendarAccountMatch("other@example.com", "owner@example.com"),
    false,
  );
});

test("creates confirmed bookings idempotently and sends the attendee an invite", async () => {
  const booking = makeBooking();
  const calls = [];
  const status = await syncGoogleCalendarBooking(
    makeDatabase(booking),
    booking.id,
    {
      getAccessToken: async () => "access-token",
      requestCalendarApi: async (url, method, accessToken, event) => {
        calls.push({ url, method, accessToken, event });
        return { ok: true, status: 200 };
      },
    },
  );

  assert.equal(status, "SYNCED");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, "POST");
  assert.equal(calls[0].accessToken, "access-token");
  assert.match(calls[0].url, /sendUpdates=all/);
  assert.equal(calls[0].event.attendees[0].email, "customer@example.com");
  assert.equal(booking.googleCalendarEventId, getGoogleCalendarEventId(booking.id));
  assert.equal(booking.googleCalendarSyncStatus, "SYNCED");
});

test("updates a rescheduled event and deletes a cancelled event", async () => {
  const rescheduled = makeBooking({
    googleCalendarEventId: getGoogleCalendarEventId("booking-123"),
    startsAt: new Date("2026-12-11T04:30:00.000Z"),
  });
  const updateCalls = [];
  await syncGoogleCalendarBooking(makeDatabase(rescheduled), rescheduled.id, {
    getAccessToken: async () => "access-token",
    requestCalendarApi: async (url, method, accessToken, event) => {
      updateCalls.push({ url, method, event });
      return { ok: true, status: 200 };
    },
  });
  assert.equal(updateCalls[0].method, "PATCH");
  assert.equal(updateCalls[0].event.start.dateTime, rescheduled.startsAt.toISOString());
  assert.equal("id" in updateCalls[0].event, false);

  const cancelled = makeBooking({
    status: "CANCELLED",
    googleCalendarEventId: getGoogleCalendarEventId("booking-123"),
  });
  const deleteCalls = [];
  const status = await syncGoogleCalendarBooking(makeDatabase(cancelled), cancelled.id, {
    getAccessToken: async () => "access-token",
    requestCalendarApi: async (url, method) => {
      deleteCalls.push({ url, method });
      return { ok: false, status: 404 };
    },
  });
  assert.equal(status, "SYNCED");
  assert.equal(deleteCalls[0].method, "DELETE");
  assert.equal(cancelled.googleCalendarEventId, getGoogleCalendarEventId(cancelled.id));
});

test("records provider failures without undoing a confirmed booking", async () => {
  const booking = makeBooking();
  const status = await syncGoogleCalendarBooking(makeDatabase(booking), booking.id, {
    getAccessToken: async () => "access-token",
    requestCalendarApi: async () => ({ ok: false, status: 403 }),
  });

  assert.equal(status, "FAILED");
  assert.equal(booking.status, "CONFIRMED");
  assert.equal(booking.googleCalendarSyncStatus, "FAILED");
});

test("removes an event if a booking is cancelled during event creation", async () => {
  const booking = makeBooking();
  const database = makeDatabase(booking);
  const originalFindUnique = database.booking.findUnique;
  let bookingReads = 0;
  database.booking.findUnique = async (query) => {
    bookingReads += 1;
    if (query.select && bookingReads === 2) {
      booking.status = "CANCELLED";
      return {
        status: booking.status,
        startsAt: booking.startsAt,
        endsAt: booking.endsAt,
      };
    }
    return originalFindUnique(query);
  };
  const calls = [];

  const status = await syncGoogleCalendarBooking(database, booking.id, {
    getAccessToken: async () => "access-token",
    requestCalendarApi: async (url, method) => {
      calls.push({ url, method });
      return { ok: method !== "DELETE", status: method === "DELETE" ? 404 : 200 };
    },
  });

  assert.equal(status, "SYNCED");
  assert.deepEqual(
    calls.map(({ method }) => method),
    ["POST", "DELETE"],
  );
  assert.equal(booking.status, "CANCELLED");
});
