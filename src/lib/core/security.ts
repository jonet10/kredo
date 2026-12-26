import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

type RateBucket = { count: number; resetAt: number };
const buckets = new Map<string, RateBucket>();

export function assertSameOrigin(request: NextRequest): NextResponse | null {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return null; // non-browser / same-origin server calls
  try {
    const o = new URL(origin);
    if (o.host !== host) {
      return NextResponse.json({ error: "Origine invalide (CSRF)." }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ error: "Origine invalide (CSRF)." }, { status: 403 });
  }
  return null;
}

export function requireSameOrigin(request: NextRequest): NextResponse | null {
  return assertSameOrigin(request);
}

export function getClientIp(request: NextRequest): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

export async function coreRateLimit(
  request: NextRequest,
  scope: string,
  limit: number,
  windowMs: number,
): Promise<NextResponse | null> {
  const ip = getClientIp(request);
  const identifier = `${scope}:${ip}`;
  // Prefer distributed DB counter (works across instances); fallback to in-memory.
  try {
    const admin = createAdminClient();
    const windowSeconds = Math.max(1, Math.ceil(windowMs / 1000));
    const { data, error } = await admin.rpc("core_check_rate_limit", {
      p_scope: scope,
      p_identifier: ip,
      p_limit: limit,
      p_window_seconds: windowSeconds,
    });
    if (!error && data && typeof data === "object") {
      const allowed = (data as { allowed?: boolean }).allowed;
      if (allowed === false) {
        return NextResponse.json(
          { error: "Trop de requêtes. Réessayez plus tard." },
          { status: 429, headers: { "Retry-After": String(windowSeconds) } },
        );
      }
      if (allowed === true) return null;
    }
  } catch {
    // fallback below
  }

  const now = Date.now();
  const b = buckets.get(identifier);
  if (!b || b.resetAt <= now) {
    buckets.set(identifier, { count: 1, resetAt: now + windowMs });
    return null;
  }
  b.count += 1;
  if (b.count > limit) {
    return NextResponse.json({ error: "Trop de requêtes. Réessayez plus tard." }, { status: 429 });
  }
  return null;
}
