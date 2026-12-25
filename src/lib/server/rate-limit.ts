import { NextResponse, type NextRequest } from "next/server";

/**
 * Single-instance in-memory rate limiter (MVP protection).
 * Production requires a distributed limiter (Vercel WAF / Redis / Supabase edge quota).
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(request: NextRequest, scope: string, limit = 20, windowMs = 60_000) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";
  const key = `${scope}:${ip}`;
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return null;
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    return NextResponse.json(
      { error: "Trop de requêtes. Réessayez dans quelques instants." },
      { status: 429, headers: { "Retry-After": String(Math.ceil((bucket.resetAt - now) / 1000)) } }
    );
  }
  return null;
}
