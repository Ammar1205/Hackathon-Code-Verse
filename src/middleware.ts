import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

const SESSION_COOKIE_NAME = "ozorko_session";

async function readRoleFromToken(token: string): Promise<string | null> {
  try {
    const secret =
      process.env.AUTH_SECRET ||
      (process.env.NODE_ENV === "production"
        ? ""
        : "ozorko-dev-fallback-secret-change-in-production");
    if (!secret) return null;
    const { payload } = await jwtVerify(
      token,
      new TextEncoder().encode(secret)
    );
    return typeof payload.role === "string" ? payload.role : null;
  } catch {
    return null;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;

  if (pathname.startsWith("/super-admin")) {
    if (!token) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    const role = await readRoleFromToken(token);
    if (!role) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (role !== "SUPER_ADMIN") {
      return NextResponse.redirect(new URL("/workspace", request.url));
    }
  }

  if (pathname.startsWith("/workspace")) {
    if (!token) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    const role = await readRoleFromToken(token);
    if (!role) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/super-admin/:path*", "/workspace/:path*"],
};
