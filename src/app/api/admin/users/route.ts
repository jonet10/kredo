import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthContext, hasPermission, forbidden, unauthorized } from "@/lib/server/auth";

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return unauthorized();
  if (!hasPermission(ctx, "users.read")) return forbidden("users.read");
  const admin = createAdminClient();

  const [profiles, verifications, limits, assignments] = await Promise.all([
    admin.from("profiles").select("id, full_name, email, phone, status, created_at").order("created_at", { ascending: false }).limit(100),
    admin.from("identity_verifications").select("id, user_id, status, document_type, submitted_at, reviewed_at").order("created_at", { ascending: false }).limit(200),
    admin.from("credit_limits").select("user_id, level, max_amount, available_amount, outstanding_amount").limit(100),
    admin.from("user_role_assignments").select("user_id, user_roles(name)").limit(200),
  ]);

  return NextResponse.json({
    profiles: profiles.data ?? [],
    verifications: verifications.data ?? [],
    creditLimits: limits.data ?? [],
    roleAssignments: assignments.data ?? [],
  });
}
