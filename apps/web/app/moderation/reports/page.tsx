import { getReportsForModerator } from "@koino/core";
import { createClient } from "@/lib/supabase/server";
import { getViewerProfile } from "@/lib/get-viewer-profile";
import { ReportsQueue } from "./reports-queue";

export default async function ModerationReportsPage() {
  const profile = await getViewerProfile();
  if (!profile) return null;

  const supabase = await createClient();
  const reports = await getReportsForModerator(supabase);

  return (
    <>
      <h1 className="text-2xl font-bold text-foreground">Reports</h1>
      {/* set_profile_status (0027) is admin-only — a leader would just get a
          permission error, so the button is hidden for them entirely rather
          than shown and failing. */}
      <ReportsQueue reports={reports} isAdmin={profile.role === "admin"} />
    </>
  );
}
