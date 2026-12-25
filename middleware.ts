import { NextRequest, NextResponse } from "next/server";

export function middleware(request: NextRequest) {
  if (["POST","PUT","PATCH","DELETE"].includes(request.method)) {
    const origin = request.headers.get("origin");
    const expectedOrigin = request.nextUrl.origin;
    if (origin && origin !== expectedOrigin) {
      return NextResponse.json({ error: "Cross-origin requests are not allowed." }, { status: 403 });
    }
    if (!origin && request.headers.get("sec-fetch-site") === "cross-site") {
      return NextResponse.json({ error: "Cross-origin requests are not allowed." }, { status: 403 });
    }
  }
  const response = NextResponse.next();
  // Authenticated/personal API data must never be cached by shared caches.
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: ["/api/:path*"],
};
