import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  createGoogleCalendarOAuthCookieOptions,
  encryptGoogleCalendarRefreshToken,
  GOOGLE_CALENDAR_OAUTH_COOKIES,
  isGoogleCalendarAccountMatch,
  redeemGoogleCalendarAuthorizationCode,
  syncPendingGoogleCalendarBookings,
} from "@/lib/google-calendar";
import { getGoogleCalendarCallbackUrl } from "@/lib/google-oidc";

export const runtime = "nodejs";

function redirectToAdmin(result) {
  const response = new NextResponse(null, {
    status: 303,
    headers: {
      Location: `/en/admin?calendar=${encodeURIComponent(result)}`,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
  const options = {
    ...createGoogleCalendarOAuthCookieOptions(),
    maxAge: 0,
  };
  for (const cookieName of Object.values(GOOGLE_CALENDAR_OAUTH_COOKIES)) {
    response.cookies.set(cookieName, "", options);
  }
  return response;
}

export async function GET(request) {
  const admin = await requireAdmin();
  if (!admin) {
    return redirectToAdmin("session_expired");
  }

  const query = new URL(request.url).searchParams;
  const stateCookie = request.cookies.get(
    GOOGLE_CALENDAR_OAUTH_COOKIES.state,
  )?.value;
  const nonce = request.cookies.get(
    GOOGLE_CALENDAR_OAUTH_COOKIES.nonce,
  )?.value;
  const codeVerifier = request.cookies.get(
    GOOGLE_CALENDAR_OAUTH_COOKIES.verifier,
  )?.value;
  if (
    !query.get("state") ||
    !stateCookie ||
    query.get("state") !== stateCookie ||
    !nonce ||
    !codeVerifier
  ) {
    return redirectToAdmin("invalid_state");
  }
  if (query.has("error")) {
    return redirectToAdmin("authorization_denied");
  }

  try {
    const { identity, refreshToken } =
      await redeemGoogleCalendarAuthorizationCode({
        callbackUrl: getGoogleCalendarCallbackUrl(new URL(request.url).search),
        codeVerifier,
        expectedState: stateCookie,
        expectedNonce: nonce,
      });
    const calendarId = process.env.GOOGLE_CALENDAR_ID;
    if (!isGoogleCalendarAccountMatch(identity.email, calendarId)) {
      return redirectToAdmin("wrong_account");
    }

    await prisma.businessSetting.upsert({
      where: { id: "default" },
      create: {
        id: "default",
        googleCalendarAccountEmail: identity.email,
        googleCalendarRefreshTokenEncrypted:
          encryptGoogleCalendarRefreshToken(refreshToken),
      },
      update: {
        googleCalendarAccountEmail: identity.email,
        googleCalendarRefreshTokenEncrypted:
          encryptGoogleCalendarRefreshToken(refreshToken),
      },
    });

    try {
      await syncPendingGoogleCalendarBookings(prisma);
    } catch {
      console.error("Google Calendar connected, but initial booking sync failed.");
    }
    return redirectToAdmin("connected");
  } catch {
    console.error("Could not complete Google Calendar authorization.");
    return redirectToAdmin("authorization_failed");
  }
}
