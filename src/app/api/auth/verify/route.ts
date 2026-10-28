import { NextResponse, type NextRequest } from "next/server";
import { verifyEmailWithToken } from "@/lib/auth/accounts";

/** Landing point for the link in the verification email. */
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  const userId = await verifyEmailWithToken(token);
  const url = new URL("/login", request.nextUrl.origin);
  url.searchParams.set(userId ? "verified" : "error", userId ? "1" : "link_invalid");
  return NextResponse.redirect(url);
}
