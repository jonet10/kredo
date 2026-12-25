import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/server/rate-limit";

const schema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email().max(255),
  phone: z.string().min(6).max(30),
  language: z.enum(["fr", "ht", "en"]).default("fr"),
  password: z.string().min(8).max(128),
});

export async function POST(request: NextRequest) {
  const rate = checkRateLimit(request, "register", 5, 60_000);
  if (rate) return rate;
  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation échouée", details: parsed.error.flatten() }, { status: 400 });
  }
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: {
        full_name: parsed.data.fullName,
        phone: parsed.data.phone,
        language: parsed.data.language,
      },
    },
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  // handle_new_user() trigger creates profile, client role, level 1 credit limit and wallet.
  return NextResponse.json({
    user: { id: data.user?.id ?? null, email: data.user?.email ?? null },
    confirmationRequired: !data.session,
  });
}
