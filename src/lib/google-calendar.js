import { createHash, createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import * as oidc from "openid-client";
import {
  getGoogleCalendarRedirectUri,
  getGoogleOidcConfiguration,
} from "./google-oidc.js";

export const GOOGLE_CALENDAR_SCOPE =
  "https://www.googleapis.com/auth/calendar.events";

export const GOOGLE_CALENDAR_OAUTH_COOKIES = {
  state: "google_calendar_oauth_state",
  verifier: "google_calendar_oauth_verifier",
  nonce: "google_calendar_oauth_nonce",
};

const GOOGLE_ISSUER = "https://accounts.google.com";
const OAUTH_COOKIE_MAX_AGE = 10 * 60;
const CALENDAR_API_ROOT = "https://www.googleapis.com/calendar/v3";
const SYNCABLE_BOOKING_STATUSES = new Set(["CONFIRMED", "COMPLETED"]);

let cachedAccessToken = null;
let cachedAccessTokenExpiresAt = 0;
let cachedRefreshTokenFingerprint = null;

class GoogleCalendarProviderError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export function createGoogleCalendarOAuthCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: OAUTH_COOKIE_MAX_AGE,
  };
}

export async function createGoogleCalendarAuthorizationRequest() {
  const configuration = await getGoogleOidcConfiguration();
  const codeVerifier = oidc.randomPKCECodeVerifier();
  const codeChallenge = await oidc.calculatePKCECodeChallenge(codeVerifier);
  const state = oidc.randomState();
  const nonce = oidc.randomNonce();
  const authorizationUrl = oidc.buildAuthorizationUrl(configuration, {
    redirect_uri: getGoogleCalendarRedirectUri(),
    scope: `openid email ${GOOGLE_CALENDAR_SCOPE}`,
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    access_type: "offline",
    prompt: "consent",
  });

  return { authorizationUrl, state, nonce, codeVerifier };
}

export function getVerifiedCalendarGoogleIdentity(claims) {
  const audience = Array.isArray(claims?.aud) ? claims.aud : [claims?.aud];
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const email =
    typeof claims?.email === "string" ? claims.email.trim().toLowerCase() : "";

  if (
    !claims ||
    claims.iss !== GOOGLE_ISSUER ||
    !clientId ||
    !audience.includes(clientId) ||
    typeof claims.exp !== "number" ||
    claims.exp <= Math.floor(Date.now() / 1000) ||
    typeof claims.sub !== "string" ||
    !claims.sub ||
    claims.sub.length > 191 ||
    email.length > 191 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    claims.email_verified !== true
  ) {
    throw new Error("Google did not provide a verified account identity.");
  }

  return { email };
}

export async function redeemGoogleCalendarAuthorizationCode({
  callbackUrl,
  codeVerifier,
  expectedState,
  expectedNonce,
}) {
  const configuration = await getGoogleOidcConfiguration();
  const tokens = await oidc.authorizationCodeGrant(
    configuration,
    callbackUrl,
    {
      pkceCodeVerifier: codeVerifier,
      expectedState,
      expectedNonce,
      idTokenExpected: true,
    },
  );
  const identity = getVerifiedCalendarGoogleIdentity(tokens.claims());
  const grantedScopes =
    typeof tokens.scope === "string" ? tokens.scope.split(/\s+/) : [];

  if (
    typeof tokens.refresh_token !== "string" ||
    !tokens.refresh_token ||
    !grantedScopes.includes(GOOGLE_CALENDAR_SCOPE)
  ) {
    throw new Error("Google Calendar authorization was not granted.");
  }

  return { identity, refreshToken: tokens.refresh_token };
}

export function isGoogleCalendarAccountMatch(identityEmail, calendarId) {
  if (
    typeof identityEmail !== "string" ||
    typeof calendarId !== "string" ||
    !calendarId.includes("@")
  ) {
    return false;
  }
  return identityEmail.trim().toLowerCase() === calendarId.trim().toLowerCase();
}

function getEncryptionKey() {
  const configuredKey = process.env.GOOGLE_CALENDAR_TOKEN_ENCRYPTION_KEY;
  if (!configuredKey) {
    throw new Error("Google Calendar token encryption key is not configured.");
  }

  const key = Buffer.from(configuredKey, "base64");
  if (
    key.length !== 32 ||
    key.toString("base64").replace(/=+$/, "") !==
      configuredKey.trim().replace(/=+$/, "")
  ) {
    throw new Error("Google Calendar token encryption key is invalid.");
  }
  return key;
}

export function encryptGoogleCalendarRefreshToken(refreshToken) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(refreshToken, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [iv, tag, ciphertext].map((part) => part.toString("base64url")).join(".");
}

export function decryptGoogleCalendarRefreshToken(encryptedToken) {
  const [encodedIv, encodedTag, encodedCiphertext, ...unexpected] =
    encryptedToken.split(".");
  if (!encodedIv || !encodedTag || !encodedCiphertext || unexpected.length) {
    throw new Error("Stored Google Calendar token is invalid.");
  }

  const decipher = createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    Buffer.from(encodedIv, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(encodedTag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(encodedCiphertext, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

export function getGoogleCalendarEventId(bookingId) {
  return `b${createHash("sha256").update(bookingId).digest("hex")}`;
}

export function buildGoogleCalendarEvent(booking) {
  return {
    id: getGoogleCalendarEventId(booking.id),
    summary: `${booking.service.name} appointment`,
    description: "Appointment booked through the Advocate Karan Khetan website.",
    start: {
      dateTime: booking.startsAt.toISOString(),
      timeZone: booking.timeZone,
    },
    end: {
      dateTime: booking.endsAt.toISOString(),
      timeZone: booking.timeZone,
    },
    attendees: [
      {
        email: booking.user.email,
        displayName: booking.user.name,
      },
    ],
    visibility: "private",
    transparency: "opaque",
    extendedProperties: {
      private: { websiteBookingId: booking.id },
    },
  };
}

function calendarApiUrl(calendarId, eventId) {
  const eventPath = eventId ? `/${encodeURIComponent(eventId)}` : "";
  const url = new URL(
    `${CALENDAR_API_ROOT}/calendars/${encodeURIComponent(calendarId)}/events${eventPath}`,
  );
  url.searchParams.set("sendUpdates", "all");
  return url.href;
}

async function getCalendarAccessToken(database, integration) {
  let refreshTokenFingerprint = createHash("sha256")
    .update(integration.googleCalendarRefreshTokenEncrypted)
    .digest("hex");
  if (
    cachedAccessToken &&
    cachedRefreshTokenFingerprint === refreshTokenFingerprint &&
    cachedAccessTokenExpiresAt > Date.now() + 60_000
  ) {
    return cachedAccessToken;
  }

  const refreshToken = decryptGoogleCalendarRefreshToken(
    integration.googleCalendarRefreshTokenEncrypted,
  );
  let tokens;
  try {
    const configuration = await getGoogleOidcConfiguration();
    tokens = await oidc.refreshTokenGrant(configuration, refreshToken);
  } catch {
    throw new GoogleCalendarProviderError(
      "Google Calendar token refresh failed.",
    );
  }
  if (typeof tokens.access_token !== "string" || !tokens.access_token) {
    throw new GoogleCalendarProviderError(
      "Google did not return a Calendar access token.",
    );
  }

  if (
    typeof tokens.refresh_token === "string" &&
    tokens.refresh_token !== refreshToken
  ) {
    const encryptedRefreshToken = encryptGoogleCalendarRefreshToken(
      tokens.refresh_token,
    );
    await database.businessSetting.update({
      where: { id: "default" },
      data: {
        googleCalendarRefreshTokenEncrypted: encryptedRefreshToken,
      },
    });
    refreshTokenFingerprint = createHash("sha256")
      .update(encryptedRefreshToken)
      .digest("hex");
  }

  cachedAccessToken = tokens.access_token;
  cachedRefreshTokenFingerprint = refreshTokenFingerprint;
  cachedAccessTokenExpiresAt =
    Date.now() + (Number(tokens.expires_in) || 3600) * 1000;
  return cachedAccessToken;
}

async function requestCalendarApi(url, method, accessToken, event) {
  return fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(event ? { "Content-Type": "application/json" } : {}),
    },
    ...(event ? { body: JSON.stringify(event) } : {}),
    signal: AbortSignal.timeout(10_000),
  });
}

async function saveSyncFailure(database, bookingId, error) {
  await database.booking.update({
    where: { id: bookingId },
    data: { googleCalendarSyncStatus: "FAILED" },
  });
  const status =
    Number.isInteger(error?.status) && error.status >= 100 && error.status <= 599
      ? error.status
      : "unavailable";
  console.error(
    "Google Calendar sync failed for booking:",
    bookingId,
    "provider status:",
    status,
  );
  return "FAILED";
}

async function syncGoogleCalendarBookingAttempt(
  database,
  bookingId,
  attempt,
  dependencies,
) {
  const booking = await database.booking.findUnique({
    where: { id: bookingId },
    include: {
      service: { select: { name: true } },
      user: { select: { name: true, email: true } },
    },
  });
  if (!booking) throw new Error("Booking was not found for Calendar sync.");

  if (
    booking.status !== "CANCELLED" &&
    !SYNCABLE_BOOKING_STATUSES.has(booking.status)
  ) {
    return booking.googleCalendarSyncStatus;
  }

  const integration = await database.businessSetting.findUnique({
    where: { id: "default" },
    select: {
      googleCalendarAccountEmail: true,
      googleCalendarRefreshTokenEncrypted: true,
    },
  });
  const calendarId = process.env.GOOGLE_CALENDAR_ID;
  if (
    !calendarId ||
    !integration?.googleCalendarRefreshTokenEncrypted ||
    !integration.googleCalendarAccountEmail
  ) {
    await database.booking.update({
      where: { id: booking.id },
      data: { googleCalendarSyncStatus: "PENDING" },
    });
    return "PENDING";
  }
  if (!isGoogleCalendarAccountMatch(integration.googleCalendarAccountEmail, calendarId)) {
    await database.booking.update({
      where: { id: booking.id },
      data: { googleCalendarSyncStatus: "PENDING" },
    });
    return "PENDING";
  }

  let accessToken;
  try {
    accessToken = dependencies.getAccessToken
      ? await dependencies.getAccessToken(integration)
      : await getCalendarAccessToken(database, integration);
  } catch (error) {
    if (!(error instanceof GoogleCalendarProviderError)) throw error;
    return saveSyncFailure(database, booking.id, error);
  }

  const eventId =
    booking.googleCalendarEventId ?? getGoogleCalendarEventId(booking.id);
  const apiRequest = dependencies.requestCalendarApi ?? requestCalendarApi;
  try {
    if (booking.status === "CANCELLED") {
      const response = await apiRequest(
        calendarApiUrl(calendarId, eventId),
        "DELETE",
        accessToken,
      );
      if (!response.ok && response.status !== 404) {
        throw new GoogleCalendarProviderError(
          "Calendar event deletion failed.",
          response.status,
        );
      }
    } else {
      const event = {
        ...buildGoogleCalendarEvent(booking),
        id: eventId,
      };
      let response = booking.googleCalendarEventId
        ? await apiRequest(
            calendarApiUrl(calendarId, eventId),
            "PATCH",
            accessToken,
            Object.fromEntries(
              Object.entries(event).filter(([key]) => key !== "id"),
            ),
          )
        : null;

      if (response?.status === 404) response = null;
      if (!response) {
        response = await apiRequest(
          calendarApiUrl(calendarId),
          "POST",
          accessToken,
          event,
        );
        if (response.status === 409) {
          response = await apiRequest(
            calendarApiUrl(calendarId, eventId),
            "PATCH",
            accessToken,
            Object.fromEntries(
              Object.entries(event).filter(([key]) => key !== "id"),
            ),
          );
        }
      }
      if (!response.ok) {
        throw new GoogleCalendarProviderError(
          "Calendar event update failed.",
          response.status,
        );
      }
    }
  } catch (error) {
    return saveSyncFailure(database, booking.id, error);
  }

  const current = await database.booking.findUnique({
    where: { id: booking.id },
    select: { status: true, startsAt: true, endsAt: true },
  });
  if (
    current &&
    (current.status !== booking.status ||
      current.startsAt.getTime() !== booking.startsAt.getTime() ||
      current.endsAt.getTime() !== booking.endsAt.getTime())
  ) {
    if (attempt < 2) {
      return syncGoogleCalendarBookingAttempt(
        database,
        bookingId,
        attempt + 1,
        dependencies,
      );
    }
    await database.booking.update({
      where: { id: booking.id },
      data: { googleCalendarSyncStatus: "PENDING" },
    });
    return "PENDING";
  }

  await database.booking.update({
    where: { id: booking.id },
    data: {
      ...(booking.status === "CANCELLED"
        ? {}
        : { googleCalendarEventId: eventId }),
      googleCalendarSyncStatus: "SYNCED",
      googleCalendarSyncedAt: new Date(),
    },
  });
  return "SYNCED";
}

export function syncGoogleCalendarBooking(database, bookingId, dependencies = {}) {
  return syncGoogleCalendarBookingAttempt(database, bookingId, 0, dependencies);
}

export async function syncPendingGoogleCalendarBookings(database, limit = 100) {
  const bookings = await database.booking.findMany({
    where: {
      OR: [
        {
          status: { in: ["CONFIRMED", "COMPLETED"] },
          googleCalendarSyncStatus: { in: ["PENDING", "FAILED"] },
        },
        {
          status: "CANCELLED",
          googleCalendarSyncStatus: { in: ["PENDING", "FAILED"] },
        },
      ],
    },
    select: { id: true },
    orderBy: { startsAt: "asc" },
    take: Math.min(Math.max(limit, 1), 100),
  });

  const results = [];
  for (const booking of bookings) {
    results.push(await syncGoogleCalendarBooking(database, booking.id));
  }

  return {
    processed: results.length,
    synced: results.filter((status) => status === "SYNCED").length,
    failed: results.filter((status) => status === "FAILED").length,
    pending: results.filter((status) => status === "PENDING").length,
  };
}
