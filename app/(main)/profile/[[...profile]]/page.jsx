import WorkspaceExport from "@/components/workspace-export";
import { UserProfile } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import { session } from "@/lib/api/server";

export default async function ProfilePage({ searchParams }) {
  if (!(await session())) redirect("/sign-in");
  const { access } = await searchParams;
  return <div className="workspace-profile flex min-w-0 flex-col items-center gap-4">
    <header className="workspace-page-heading w-full"><h1>Profile</h1><p>Manage your name, email and sign-in settings.</p></header>
    {access === "review" && <p role="status">Verify your primary email in Clerk. If it is already verified, ask your installation operator to review the finance account link.</p>}
    <UserProfile routing="path" path="/profile" />
    {access !== "review" && <WorkspaceExport />}
  </div>;
}
