"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSessionToken } from "@/components/clerk-session";
import { signInFor } from "@/lib/auth/return-to";

export default function WorkspaceExport() {
  const getToken = useSessionToken();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function download() {
    setPending(true);
    setMessage("");
    try {
      const token = await getToken();
      const response = await fetch("/api/v1/data-export/", { headers: token ? { Authorization: "Bearer " + token } : {}, credentials: "omit", cache: "no-store" });
      if (response.status === 401) {
        window.location.assign(signInFor("/profile"));
        return;
      }
      if (!response.ok) throw new Error("The export is unavailable. Try again.");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "welthiq-workspace.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage("Your workspace export is ready.");
    } catch (error) {
      setMessage(error.message || "The export could not be completed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="workspace-panel w-full">
      <h2 className="text-xl font-semibold">Your workspace data</h2>
      <p className="mb-4 mt-1 text-sm text-muted-foreground">Download your accounts, transactions, goals, budgets, notifications and billing records as JSON.</p>
      <Button type="button" variant="outline" onClick={download} disabled={pending}><Download aria-hidden="true" />{pending ? "Preparing export…" : "Download workspace data"}</Button>
      {message && <p className="mt-3 text-sm" role="status">{message}</p>}
    </section>
  );
}
