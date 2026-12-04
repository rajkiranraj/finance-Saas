"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSessionToken } from "@/components/clerk-session";
import { api } from "@/lib/api/browser";
import { formatCurrencyINR } from "@/lib/utils";

export default function GoalsPanel({ accounts, goals }) {
  const router = useRouter();
  const getToken = useSessionToken();
  const heading = useId();
  const [editing, setEditing] = useState(null);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const choices = accounts.filter(account => (editing?.archived && account.id === editing.accountId) || !goals.some(goal => !goal.archived && goal.accountId === account.id && goal.id !== editing?.id));

  async function save(path, method, payload, message, formElement) {
    setPending(true);
    setNotice("");
    try {
      await api(path, method, payload, await getToken());
      formElement?.reset();
      setEditing(null);
      setNotice(message);
      router.refresh();
    } catch (error) {
      setNotice(error.message);
    } finally {
      setPending(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      name: form.get("name"), accountId: form.get("accountId"),
      target: form.get("target").trim(), targetDate: form.get("targetDate") || null,
    };
    if (!/^\d+(?:\.\d{1,2})?$/.test(payload.target) || Number(payload.target) <= 0) {
      setNotice("Enter a positive target with up to two decimal places.");
      return;
    }
    if (editing) save(`goals/${editing.id}/`, "PATCH", payload, "Goal updated.");
    else save("goals/", "POST", payload, "Goal created.", event.currentTarget);
  }

  return (
    <>
      {goals.length > 0 && <div className="grid gap-4 md:grid-cols-2">
        {goals.map(goal => {
          const percent = Math.min(100, Number(goal.saved) / Number(goal.target) * 100);
          return (
            <article className="workspace-panel space-y-4" key={goal.id}>
              <div className="flex flex-wrap items-center gap-3">
                <span className="grid size-10 place-items-center rounded-full bg-accent text-primary"><Target size={18} aria-hidden="true" /></span>
                <div className="min-w-0">
                  <h2 className="break-words text-lg font-semibold">{goal.name}</h2>
                  <Link className="break-words text-sm text-muted-foreground underline" href={`/account/${goal.accountId}`}>{goal.accountName}</Link>
                </div>
              </div>
              <p>{formatCurrencyINR(goal.saved)} saved of {formatCurrencyINR(goal.target)}</p>
              <progress aria-label={`Progress for ${goal.name}`} className="workspace-goal-progress w-full" max={100} value={percent} />
              <p className="text-sm text-muted-foreground">{goal.archived ? "Archived" : goal.targetDate ? `Target date · ${goal.targetDate}` : "No target date"}</p>
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline" size="sm"><a href="#goal-form" onClick={() => { setEditing(goal); setNotice(""); }}>Edit goal</a></Button>
                {!goal.archived && <Button disabled={pending} variant="ghost" size="sm" onClick={() => save(`goals/${goal.id}/`, "PATCH", { archived: true }, "Goal archived.")}>Archive</Button>}
              </div>
            </article>
          );
        })}
      </div>}
      <section id="goal-form" aria-labelledby={heading} className="workspace-panel scroll-mt-28">
        <h2 id={heading} className="text-xl font-semibold">{editing ? "Edit savings goal" : "Create a savings goal"}</h2>
        <p className="mb-4 mt-1 text-sm text-muted-foreground">Each account can track one active goal. Goal progress follows the account balance and is capped at 100%.</p>
        {!accounts.length ? (
          <Button asChild><Link href="/onboarding">Set up an account</Link></Button>
        ) : choices.length ? (
          <form className="grid gap-3 sm:grid-cols-2" key={editing?.id ?? "new"} onSubmit={submit}>
            <label className="text-sm">Goal name<Input name="name" placeholder="Emergency fund" className="mt-1" required maxLength={100} defaultValue={editing?.name} /></label>
            <label className="text-sm">Account
              <select name="accountId" defaultValue={editing?.accountId} required className="mt-1 h-9 w-full rounded-lg border bg-card px-2">
                {choices.map(account => <option key={account.id} value={account.id}>{account.name}</option>)}
              </select>
            </label>
            <label className="text-sm">Target amount (INR)<Input name="target" inputMode="decimal" placeholder="10000.00" className="mt-1" required defaultValue={editing?.target} /></label>
            <label className="text-sm">Target date (optional)<Input name="targetDate" className="mt-1" type="date" defaultValue={editing?.targetDate ?? ""} /></label>
            <div className="mt-1 flex flex-wrap gap-2 sm:col-span-2">
              <Button disabled={pending} type="submit">{editing ? "Save changes" : "Create goal"}</Button>
              {editing && <Button variant="ghost" type="button" onClick={() => setEditing(null)}>Cancel edit</Button>}
            </div>
          </form>
        ) : <p className="text-sm">All accounts have an active goal. Archive a goal to reuse its account.</p>}
        {notice && <p className="mt-3 text-sm" role="status">{notice}</p>}
      </section>
    </>
  );
}
