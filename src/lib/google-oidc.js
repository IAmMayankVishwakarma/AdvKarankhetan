import * as oidc from "openid-client";

const GOOGLE_ISSUER = new URL("https://accounts.google.com");
const GOOGLE_LOGIN_CALLBACK_PATH = "/api/auth/google/callback";
const GOOGLE_CALENDAR_CALLBACK_PATH =
  "/api/admin/calendar/google/callback";

let configurationPromise;

function isAllowedCallback(url) {
  const isLocalDevelopment =
    process.env.NODE_ENV !== "production" &&
    ["localhost", "127.0.0.1"].includes(url.hostname) &&
    url.protocol === "http:";

  return (
    url.protocol === "https:" ||
    isLocalDevelopment
  );
}

export function getGoogleOAuthSettings() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error("Google OAuth configuration is incomplete.");
  }

  const callback = new URL(redirectUri);
  if (
    callback.pathname !== GOOGLE_LOGIN_CALLBACK_PATH ||
    callback.search ||
    callback.hash ||
    callback.username ||
    callback.password ||
    !isAllowedCallback(callback)
  ) {
    throw new Error("Google OAuth callback URL is invalid.");
  }

  return { clientId, clientSecret, redirectUri: callback.href };
}

export function getGoogleCalendarRedirectUri() {
  const { redirectUri } = getGoogleOAuthSettings();
  const loginCallback = new URL(redirectUri);
  const calendarCallback = new URL(
    GOOGLE_CALENDAR_CALLBACK_PATH,
    loginCallback.origin,
  );

  if (!isAllowedCallback(calendarCallback)) {
    throw new Error("Google Calendar callback URL is invalid.");
  }

  return calendarCallback.href;
}

export function getGoogleCalendarCallbackUrl(search) {
  const callbackUrl = new URL(getGoogleCalendarRedirectUri());
  callbackUrl.search = search;
  return callbackUrl;
}

export async function getGoogleOidcConfiguration() {
  const { clientId, clientSecret } = getGoogleOAuthSettings();
  if (!configurationPromise) {
    configurationPromise = oidc
      .discovery(GOOGLE_ISSUER, clientId, clientSecret)
      .catch((error) => {
        configurationPromise = undefined;
        throw error;
      });
  }
  return configurationPromise;
}
