import { NextResponse } from "next/server";
import { getAuthContext, unauthorized } from "@/lib/server/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  const admin = createAdminClient();
  const [score, levels, reviews] = await Promise.all([
    admin.from("credit_scores").select("*").eq("user_id", ctx.userId).order("calculated_at", { ascending: false }).limit(1).maybeSingle(),
    admin.from("score_levels").select("*").order("level"),
    admin.from("score_review_requests").select("*").eq("user_id", ctx.userId).order("created_at", { ascending: false }).limit(10),
  ]);
  return NextResponse.json({ score: score.data, levels: levels.data ?? [], reviews: reviews.data ?? [] });
}
