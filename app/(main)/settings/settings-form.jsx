"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSessionToken } from "@/components/clerk-session";
import { api } from "@/lib/api/browser";
import { defaultCategories } from "@/data/categories";

export default function SettingsForm({ preferences, rules }) {
  const router = useRouter();
  const token = useSessionToken();
  const [type, setType] = useState("EXPENSE");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  async function write(path, method, data, message) {
    setBusy(true);
    setStatus("");
    try {
      await api(path, method, data, await token());
      setStatus(message);
      router.refresh();
      return true;
    } catch (error) {
      setStatus(error.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <form className="workspace-panel space-y-4" onSubmit={event => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        write("preferences/", "PUT", { reportEmail: values.has("reports"), alertEmail: values.has("alerts") }, "Email preferences saved.");
      }}>
        <h2 className="text-xl font-semibold">Email notifications</h2>
        <p className="text-sm text-muted-foreground">
          {preferences.emailAvailable ? "Control scheduled email delivery." : "Scheduled email is unavailable on this installation. You can set your preferences for when it is enabled."} Reports and alerts remain in your workspace.
        </p>
        <label className="flex items-center gap-3"><input type="checkbox" name="reports" defaultChecked={preferences.reportEmail} className="accent-primary" /> Monthly reports</label>
        <label className="flex items-center gap-3"><input type="checkbox" name="alerts" defaultChecked={preferences.alertEmail} className="accent-primary" /> Budget alerts</label>
        <Button type="submit" disabled={busy}>Save email preferences</Button>
      </form>
      <section className="workspace-panel space-y-4">
        <h2 className="text-xl font-semibold">Category rules</h2>
        <p className="text-sm text-muted-foreground">A phrase in a new transaction description can suggest a category. Longer matches take priority. You choose whether to apply the suggestion.</p>
        <form className="grid gap-3 sm:grid-cols-3" onSubmit={async event => {
          event.preventDefault();
          const form = event.currentTarget;
          const fields = new FormData(form);
          const ok = await write("category-rules/", "POST", Object.fromEntries(fields), "Category rule added.");
          if (ok) form.elements.phrase.value = "";
        }}>
          <label className="text-sm">Description contains<Input className="mt-1" name="phrase" required minLength={2} maxLength={100} placeholder="e.g. Metro" /></label>
          <label className="text-sm">Transaction type<select className="mt-1 block h-9 w-full rounded-lg border bg-card px-2" name="type" value={type} onChange={event => setType(event.target.value)}>
            <option value="EXPENSE">Expense</option><option value="INCOME">Income</option>
          </select></label>
          <label className="text-sm">Category<select key={type} className="mt-1 block h-9 w-full rounded-lg border bg-card px-2" name="category">
            {defaultCategories.filter(category => category.type === type).map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select></label>
          <Button type="submit" disabled={busy} className="w-fit">Add rule</Button>
        </form>
        {rules.length ? <ul className="divide-y border-t">
          {rules.map(rule => <li key={rule.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <span className="break-words"><strong>{rule.phrase}</strong> · {defaultCategories.find(item => item.id === rule.category)?.name ?? rule.category} · {rule.type.toLowerCase()}</span>
            <Button variant="outline" type="button" disabled={busy} onClick={() => write(`category-rules/${rule.id}/`, "PATCH", { enabled: !rule.enabled }, rule.enabled ? "Rule paused." : "Rule enabled.")}>{rule.enabled ? "Pause rule" : "Enable rule"}</Button>
          </li>)}
        </ul> : <p className="text-sm text-muted-foreground">No category rules yet.</p>}
      </section>
      {status && <p role="status" className="text-sm">{status}</p>}
    </div>
  );
}
