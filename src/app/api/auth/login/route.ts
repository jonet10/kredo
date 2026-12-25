import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/server/rate-limit";

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(6).max(128),
});

export async function POST(request: NextRequest) {
  const rate = checkRateLimit(request, "login", 30, 60_000);
  if (rate) return rate;
  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Identifiants invalides." }, { status: 400 });

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return NextResponse.json({ error: "Email ou mot de passe incorrect." }, { status: 401 });
  return NextResponse.json({ user: { id: data.user.id, email: data.user.email } });
}
