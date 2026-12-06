import * as oidc from "openid-client";

const GOOGLE_ISSUER_ID = "https://accounts.google.com";
const GOOGLE_ISSUER = new URL(GOOGLE_ISSUER_ID);
const GOOGLE_CALLBACK_PATH = "/api/auth/google/callback";
const OAUTH_COOKIE_MAX_AGE = 10 * 60;

export const GOOGLE_OAUTH_COOKIES = {
  state: "google_oauth_state",
  verifier: "google_oauth_verifier",
  nonce: "google_oauth_nonce",
  locale: "google_oauth_locale",
};

let configurationPromise;

function getOAuthSettings() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error("Google OAuth configuration is incomplete.");
  }

  const callback = new URL(redirectUri);
  const isLocalDevelopment =
    process.env.NODE_ENV !== "production" &&
    ["localhost", "127.0.0.1"].includes(callback.hostname) &&
    callback.protocol === "http:";

  if (
    callback.pathname !== GOOGLE_CALLBACK_PATH ||
    callback.search ||
    callback.hash ||
    callback.username ||
    callback.password ||
    (callback.protocol !== "https:" && !isLocalDevelopment)
  ) {
    throw new Error("Google OAuth callback URL is invalid.");
  }

  return { clientId, clientSecret, redirectUri: callback.href };
}

async function getConfiguration() {
  const { clientId, clientSecret } = getOAuthSettings();
  if (!configurationPromise) {
    configurationPromise = oidc.discovery(
      GOOGLE_ISSUER,
      clientId,
      clientSecret,
    ).catch((error) => {
      configurationPromise = undefined;
      throw error;
    });
  }
  return configurationPromise;
}

export function getGoogleCallbackUrl(search) {
  const { redirectUri } = getOAuthSettings();
  const callbackUrl = new URL(redirectUri);
  callbackUrl.search = search;
  return callbackUrl;
}

export function createOAuthCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: OAUTH_COOKIE_MAX_AGE,
  };
}

export function isValidOAuthState(queryState, cookieState) {
  return (
    typeof queryState === "string" &&
    typeof cookieState === "string" &&
    queryState.length > 0 &&
    queryState === cookieState
  );
}

export async function createGoogleAuthorizationRequest() {
  const { redirectUri } = getOAuthSettings();
  const configuration = await getConfiguration();
  const codeVerifier = oidc.randomPKCECodeVerifier();
  const codeChallenge = await oidc.calculatePKCECodeChallenge(codeVerifier);
  const state = oidc.randomState();
  const nonce = oidc.randomNonce();
  const authorizationUrl = oidc.buildAuthorizationUrl(configuration, {
    redirect_uri: redirectUri,
    scope: "openid email profile",
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });

  return { authorizationUrl, state, nonce, codeVerifier };
}

export function getVerifiedGoogleIdentity(
  claims,
  { clientId = process.env.GOOGLE_CLIENT_ID, now = Date.now() } = {},
) {
  const audience = Array.isArray(claims?.aud)
    ? claims.aud
    : [claims?.aud];

  if (
    !claims ||
    claims.iss !== GOOGLE_ISSUER_ID ||
    !clientId ||
    !audience.includes(clientId) ||
    typeof claims.exp !== "number" ||
    claims.exp <= Math.floor(now / 1000) ||
    typeof claims.sub !== "string" ||
    !claims.sub ||
    claims.sub.length > 191 ||
    typeof claims.email !== "string" ||
    claims.email.length > 191 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(claims.email) ||
    claims.email_verified !== true
  ) {
    throw new Error("Google did not provide a verified account identity.");
  }

  const email = claims.email.trim().toLowerCase();
  const suppliedName =
    typeof claims.name === "string" ? claims.name.trim() : "";

  return {
    providerAccountId: claims.sub,
    email,
    name: (suppliedName || email.split("@")[0]).slice(0, 100),
  };
}

export async function redeemGoogleAuthorizationCode({
  callbackUrl,
  codeVerifier,
  expectedState,
  expectedNonce,
}) {
  const configuration = await getConfiguration();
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

  return getVerifiedGoogleIdentity(tokens.claims());
}

const googleUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  blockedAt: true,
};

function activeUser(user) {
  return user?.status === "ACTIVE" && !user.blockedAt;
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

export async function resolveGoogleUser(database, identity) {
  const linkedAccount = await database.oAuthAccount.findUnique({
    where: {
      provider_providerAccountId: {
        provider: "google",
        providerAccountId: identity.providerAccountId,
      },
    },
    select: { user: { select: googleUserSelect } },
  });

  if (linkedAccount) {
    return activeUser(linkedAccount.user)
      ? publicUser(linkedAccount.user)
      : null;
  }

  try {
    const result = await database.$transaction(async (transaction) => {
      const matchingUser = await transaction.user.findFirst({
        where: { email: { equals: identity.email, mode: "insensitive" } },
        select: { id: true },
      });

      if (matchingUser) return null;

      return transaction.user.create({
        data: {
          name: identity.name,
          email: identity.email,
          passwordHash: null,
          role: "USER",
          oauthAccounts: {
            create: {
              provider: "google",
              providerAccountId: identity.providerAccountId,
            },
          },
        },
        select: googleUserSelect,
      });
    });

    return result && activeUser(result) ? publicUser(result) : null;
  } catch (error) {
    if (error?.code !== "P2002") throw error;

    const concurrentAccount = await database.oAuthAccount.findUnique({
      where: {
        provider_providerAccountId: {
          provider: "google",
          providerAccountId: identity.providerAccountId,
        },
      },
      select: { user: { select: googleUserSelect } },
    });

    return concurrentAccount && activeUser(concurrentAccount.user)
      ? publicUser(concurrentAccount.user)
      : null;
  }
}
