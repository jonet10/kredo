import { NextResponse } from "next/server";
import { getAuthContext, unauthorized, forbidden, hasPermission } from "@/lib/server/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!hasPermission(ctx, "scores.read")) return forbidden("scores.read");
  const admin = createAdminClient();
  const [scores, reviews] = await Promise.all([
    admin.from("credit_scores").select("*, profile:profiles(full_name,email)").order("calculated_at", { ascending: false }).limit(100),
    admin.from("score_review_requests").select("*, profile:profiles(full_name,email)").order("created_at", { ascending: false }).limit(100),
  ]);
  return NextResponse.json({ scores: scores.data ?? [], reviews: reviews.data ?? [] });
}
