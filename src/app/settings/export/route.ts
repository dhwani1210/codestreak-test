import { requireUser } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { exportUserData } from "@/server/export-service";

export async function GET() {
  const user = await requireUser();
  const data = await exportUserData(createAdminSupabase(), user.id, user.email);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="codestreak-data.json"',
      "Cache-Control": "no-store",
    },
  });
}
