import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import {
  createGoogleCalendarAuthorizationRequest,
  createGoogleCalendarOAuthCookieOptions,
  GOOGLE_CALENDAR_OAUTH_COOKIES,
} from "@/lib/google-calendar";

export const runtime = "nodejs";

export async function GET() {
  const admin = await requireAdmin();
  if (!admin) {
    return new NextResponse(null, {
      status: 303,
      headers: { Location: "/en/login?returnTo=%2Fen%2Fadmin" },
    });
  }

  try {
    const { authorizationUrl, state, nonce, codeVerifier } =
      await createGoogleCalendarAuthorizationRequest();
    const response = NextResponse.redirect(authorizationUrl);
    const options = createGoogleCalendarOAuthCookieOptions();
    response.cookies.set(GOOGLE_CALENDAR_OAUTH_COOKIES.state, state, options);
    response.cookies.set(GOOGLE_CALENDAR_OAUTH_COOKIES.nonce, nonce, options);
    response.cookies.set(
      GOOGLE_CALENDAR_OAUTH_COOKIES.verifier,
      codeVerifier,
      options,
    );
    return response;
  } catch {
    console.error("Could not start Google Calendar authorization.");
    return new NextResponse(null, {
      status: 303,
      headers: { Location: "/en/admin?calendar=unavailable" },
    });
  }
}
