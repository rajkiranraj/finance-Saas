"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useSessionToken } from "@/components/clerk-session";
import { api } from "@/lib/api/browser";
import { formatCurrencyINR } from "@/lib/utils";

const displayDate = (value) => value ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(new Date(value)) : "—";

export default function BillingPanel({ billing }) {
  const { enabled, plan, subscription, usage, plans, receipts } = billing;
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const getToken = useSessionToken();
  const router = useRouter();
  const canSubscribe = !subscription || (["cancelled", "completed", "expired"].includes(subscription.state) && plan === "free");
  const canChange = subscription?.state === "active" && !subscription.cancelPending && !subscription.pendingPlan && !subscription.changeInProgress;
  const canCancel = subscription && !["creating", "cancelled", "completed", "expired"].includes(subscription.state) && !subscription.cancelPending && !subscription.changeInProgress;

  async function act(action) {
    setBusy(true);
    setNotice("");
    try {
      const result = await api("billing/", "POST", { action, plan: selected }, await getToken());
      if (result.url) window.location.assign(result.url);
      else {
        setNotice(action === "cancel" ? "Cancellation confirmed." : "Plan change requested for the next billing cycle.");
        router.refresh();
      }
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="workspace-panel space-y-4">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div><dt className="text-sm text-muted-foreground">Current access</dt><dd className="capitalize">{plan}</dd></div>
          <div><dt className="text-sm text-muted-foreground">Status</dt><dd className="capitalize">{subscription?.state || "Free"}</dd></div>
          <div><dt className="text-sm text-muted-foreground">{subscription?.cancelPending ? "Access ends" : "Next renewal"}</dt><dd>{displayDate(subscription?.cancelPending ? subscription.paidUntil : subscription?.renewalAt)}</dd></div>
          <div><dt className="text-sm text-muted-foreground">Receipt scans this month</dt><dd>{usage.limit === null ? "No billing quota active" : `${usage.scans} / ${usage.limit}`}</dd></div>
        </dl>
        {!enabled && <p className="text-sm text-muted-foreground">Recurring billing is unavailable on this installation.</p>}
        {subscription?.pendingPlan && <p className="text-sm">Scheduled plan: <strong className="capitalize">{subscription.pendingPlan}</strong></p>}
        {subscription?.cancelPending && <p className="text-sm">Cancellation is scheduled for the end of the billing cycle.</p>}
        {["pending","halted"].includes(subscription?.state) && <p role="status">A renewal payment failed. Retry or update your payment method in Razorpay.</p>}
        {subscription?.changeInProgress && <p role="status">A billing change is awaiting confirmation. Contact support if this persists.</p>}
        {subscription?.state === "creating" && <p role="status">Checkout is awaiting confirmation. Contact support before starting a new subscription.</p>}
        {enabled && subscription?.checkoutUrl && <Button asChild><a href={subscription.checkoutUrl}>Continue checkout</a></Button>}
        {enabled && (canSubscribe || canChange) && (
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm">Monthly plan
              <select value={selected} onChange={e => setSelected(e.target.value)} className="mt-1 block rounded-xl border bg-card p-2">
                <option value="">Choose a plan</option>
                {plans.filter(item => item.id !== plan).map(item => <option key={item.id} value={item.id}>{item.id} · {formatCurrencyINR(item.amount)} · {item.scans} scans</option>)}
              </select>
            </label>
            <Button disabled={busy || !selected} onClick={() => act(canSubscribe ? "subscribe" : "change")}>{canSubscribe ? "Start checkout" : "Change plan next cycle"}</Button>
          </div>
        )}
        {enabled && canCancel && <Button disabled={busy} variant="outline" onClick={() => {
          if (window.confirm("Cancel this subscription? Paid access will continue through the paid period.")) act("cancel");
        }}>Cancel subscription</Button>}
        {notice && <p role="status" className="text-sm">{notice}</p>}
      </div>
      <section className="workspace-panel" aria-labelledby="billing-receipts">
        <h2 id="billing-receipts" className="mb-3 text-xl font-semibold">Payment receipts</h2>
        {receipts.length ? <ul className="divide-y">{receipts.map(receipt => (
          <li key={receipt.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div><time dateTime={receipt.date}>{displayDate(receipt.date)}</time><p className="text-sm text-muted-foreground">{receipt.id}</p></div>
            <strong>{formatCurrencyINR(receipt.amount)}</strong>
            <a className="text-sm underline" download={`welthiq-${receipt.id}.txt`} href={"data:text/plain;charset=utf-8," + encodeURIComponent(`WelthIQ payment receipt\nDate: ${displayDate(receipt.date)}\nRazorpay reference: ${receipt.id}\nPaid: INR ${receipt.amount}\n`)}>Download receipt</a>
          </li>
        ))}</ul> : <p className="text-sm text-muted-foreground">No subscription payments yet.</p>}
      </section>
    </>
  );
}
