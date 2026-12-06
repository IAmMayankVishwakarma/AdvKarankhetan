import { NextResponse } from "next/server";
import { routing } from "@/i18n/routing";
import {
  createGoogleAuthorizationRequest,
  createOAuthCookieOptions,
  GOOGLE_OAUTH_COOKIES,
} from "@/lib/google-oauth";

export const runtime = "nodejs";

function safeLocale(value) {
  return routing.locales.includes(value) ? value : routing.defaultLocale;
}

function failureRedirect(locale) {
  return new Response(null, {
    status: 303,
    headers: {
      Location: `/${locale}/login?error=google`,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}

export async function GET(request) {
  const locale = safeLocale(new URL(request.url).searchParams.get("locale"));

  try {
    const { authorizationUrl, state, nonce, codeVerifier } =
      await createGoogleAuthorizationRequest();
    const response = NextResponse.redirect(authorizationUrl);
    const options = createOAuthCookieOptions();

    response.cookies.set(GOOGLE_OAUTH_COOKIES.state, state, options);
    response.cookies.set(GOOGLE_OAUTH_COOKIES.verifier, codeVerifier, options);
    response.cookies.set(GOOGLE_OAUTH_COOKIES.nonce, nonce, options);
    response.cookies.set(GOOGLE_OAUTH_COOKIES.locale, locale, options);
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  } catch {
    console.error("Google OAuth authorization could not be started.");
    return failureRedirect(locale);
  }
}
