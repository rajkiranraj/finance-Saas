import WorkspaceNav from "@/components/workspace-nav";
import { session } from "@/lib/api/server";
import { redirect } from "next/navigation";

export default async function MainLayout({ children }) {
  if (!(await session())) redirect("/sign-in");

  return (
    <div className="app-shell">
      <WorkspaceNav />
      {children}
    </div>
  );
}
