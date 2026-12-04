"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function WorkspaceError() {
  return (
    <section className="workspace-panel mx-auto max-w-xl">
      <header className="workspace-error-heading mb-5">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Finance workspace unavailable</h1>
        <p className="mt-2 text-muted-foreground">Try again to reconnect to the finance service.</p>
      </header>
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => window.location.reload()}>Try again</Button>
        <Button asChild variant="outline"><Link href="/dashboard">Dashboard</Link></Button>
      </div>
    </section>
  );
}
