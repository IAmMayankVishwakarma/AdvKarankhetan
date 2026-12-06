import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/password";
import { createSessionRecord, deleteSessionRecord } from "@/lib/session-store";

const SESSION_COOKIE = "portfolio_session";
const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

export { hashPassword, verifyPassword };

export function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS);
  const cookieStore = await cookies();
  const previousToken = cookieStore.get(SESSION_COOKIE)?.value;

  await createSessionRecord(prisma, {
    previousTokenHash: previousToken ? hashToken(previousToken) : null,
    tokenHash: hashToken(token),
    userId,
    expiresAt,
  });

  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function getSessionUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });

  if (!session || session.expiresAt <= new Date()) {
    if (session) {
      await prisma.session.delete({ where: { id: session.id } });
    }
    return null;
  }

  if (session.user.status !== "ACTIVE" || session.user.blockedAt) return null;

  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    role: session.user.role,
  };
}

export async function requireUser() {
  return getSessionUser();
}

export async function requireAdmin() {
  const user = await getSessionUser();
  return user?.role === "ADMIN" ? user : null;
}

export async function authorizeAdmin() {
  const user = await getSessionUser();
  if (!user) {
    return {
      user: null,
      response: Response.json({ error: "Authentication required." }, { status: 401 }),
    };
  }
  if (user.role !== "ADMIN") {
    return {
      user: null,
      response: Response.json({ error: "Administrator access required." }, { status: 403 }),
    };
  }
  return { user, response: null };
}

export async function deleteCurrentSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;

  await deleteSessionRecord(prisma, token ? hashToken(token) : null);
  cookieStore.delete(SESSION_COOKIE);
}
