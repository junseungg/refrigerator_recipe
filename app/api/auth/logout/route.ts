import { forbidden, isTrustedRequest } from "@/lib/api-guard";
import { createSupabaseServer } from "@/lib/supabase/server";

export async function POST(request: Request) {
  if (!isTrustedRequest(request)) return forbidden();
  const supabase = await createSupabaseServer();
  await supabase.auth.signOut({ scope: "local" });
  return Response.json({ ok: true });
}
