import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { getEnv } from "@/config/env";
import type { UserRole } from "@/types";

export const SESSION_COOKIE_NAME = "ozorko_session";
export const ACTIVE_ORG_COOKIE_NAME = "ozorko_active_org";
export const ACTIVE_BRANCH_COOKIE_NAME = "ozorko_active_branch";

export interface SessionTokenPayload {
  sub: string;
  role: UserRole;
  organizationId: string | null;
  tokenVersion: number;
}

function getSecretKey(): Uint8Array {
  const { AUTH_SECRET } = getEnv();
  return new TextEncoder().encode(AUTH_SECRET);
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

export async function verifyPassword(
  plain: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export async function signSessionToken(
  payload: SessionTokenPayload,
  rememberMe: boolean
): Promise<string> {
  const expiry = rememberMe ? "30d" : "1d";
  return new SignJWT({
    role: payload.role,
    organizationId: payload.organizationId,
    tokenVersion: payload.tokenVersion,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(expiry)
    .sign(getSecretKey());
}

export async function verifySessionToken(
  token: string
): Promise<SessionTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (!payload.sub || !payload.role) return null;
    return {
      sub: payload.sub,
      role: payload.role as UserRole,
      organizationId:
        typeof payload.organizationId === "string"
          ? payload.organizationId
          : null,
      tokenVersion:
        typeof payload.tokenVersion === "number" ? payload.tokenVersion : 0,
    };
  } catch {
    return null;
  }
}

export async function setSessionCookie(token: string, rememberMe: boolean) {
  const cookieStore = await cookies();
  const maxAge = rememberMe ? 60 * 60 * 24 * 30 : 60 * 60 * 24;
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });
}

export async function clearSessionCookies() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
  cookieStore.delete(ACTIVE_ORG_COOKIE_NAME);
  cookieStore.delete(ACTIVE_BRANCH_COOKIE_NAME);
}

export async function setActiveOrgCookie(orgId: string | null) {
  const cookieStore = await cookies();
  if (!orgId) {
    cookieStore.delete(ACTIVE_ORG_COOKIE_NAME);
    return;
  }
  cookieStore.set(ACTIVE_ORG_COOKIE_NAME, orgId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function getActiveOrgCookie(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(ACTIVE_ORG_COOKIE_NAME)?.value ?? null;
}
