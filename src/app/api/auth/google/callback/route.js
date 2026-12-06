import { cookies } from "next/headers";
import { routing } from "@/i18n/routing";
import { createSession } from "@/lib/auth";
import {
  createOAuthCookieOptions,
  getGoogleCallbackUrl,
  GOOGLE_OAUTH_COOKIES,
  isValidOAuthState,
  redeemGoogleAuthorizationCode,
  resolveGoogleUser,
} from "@/lib/google-oauth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

function safeLocale(value) {
  return routing.locales.includes(value) ? value : routing.defaultLocale;
}

function redirectToLogin(locale) {
  return new Response(null, {
    status: 303,
    headers: {
      Location: `/${locale}/login?error=google`,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}

function clearOAuthCookies(cookieStore) {
  const options = {
    ...createOAuthCookieOptions(),
    maxAge: 0,
  };

  for (const name of Object.values(GOOGLE_OAUTH_COOKIES)) {
    cookieStore.set(name, "", options);
  }
}

export async function GET(request) {
  const cookieStore = await cookies();
  const locale = safeLocale(
    cookieStore.get(GOOGLE_OAUTH_COOKIES.locale)?.value,
  );
  const query = new URL(request.url).searchParams;
  const queryState = query.get("state");
  const cookieState = cookieStore.get(GOOGLE_OAUTH_COOKIES.state)?.value;
  const codeVerifier = cookieStore.get(GOOGLE_OAUTH_COOKIES.verifier)?.value;
  const nonce = cookieStore.get(GOOGLE_OAUTH_COOKIES.nonce)?.value;

  if (!isValidOAuthState(queryState, cookieState)) {
    clearOAuthCookies(cookieStore);
    return redirectToLogin(locale);
  }

  if (query.has("error") || !query.get("code") || !codeVerifier || !nonce) {
    clearOAuthCookies(cookieStore);
    return redirectToLogin(locale);
  }

  try {
    const callbackUrl = getGoogleCallbackUrl(new URL(request.url).search);
    const identity = await redeemGoogleAuthorizationCode({
      callbackUrl,
      codeVerifier,
      expectedState: cookieState,
      expectedNonce: nonce,
    });
    const user = await resolveGoogleUser(prisma, identity);

    if (!user) {
      clearOAuthCookies(cookieStore);
      return redirectToLogin(locale);
    }

    await createSession(user.id);
    clearOAuthCookies(cookieStore);
    return new Response(null, {
      status: 303,
      headers: {
        Location: `/${locale}/account`,
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch {
    console.error("Google OAuth authentication failed.");
    clearOAuthCookies(cookieStore);
    return redirectToLogin(locale);
  }
}
