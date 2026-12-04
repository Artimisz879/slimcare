import { redirect } from "next/navigation";

/** Old location kept as a redirect so bookmarks and notifications keep working. */
export default function LegacyActivitiesPage() {
  redirect("/portal/plan/activities");
}
