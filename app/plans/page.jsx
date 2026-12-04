"use client";

import { useSessionToken } from "@/components/clerk-session";
import { api } from "@/lib/api/browser";
import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Check } from "lucide-react";
import { formatCurrencyINR } from "@/lib/utils";

import { PLANS } from "@/data/plans";

export default function PlansPage() {
  const getToken = useSessionToken();
  const [loadingPlanId, setLoadingPlanId] = useState(null);

  const [enabled, setEnabled] = useState(false);
  useEffect(() => { api("capabilities/").then(c => setEnabled(c.payments)).catch(() => setEnabled(false)); }, []);
  async function handleBuy(planId) {
    try {
      setLoadingPlanId(planId);
      const json = await api("payments/payment-link/", "POST", { planId }, await getToken());
      window.location.href = json.url;
    } catch (error) {
      toast.error(error?.message || "Something went wrong");
    } finally {
      setLoadingPlanId(null);
    }
  }

  return (
    <div className="site-wrap pb-24 pt-36">
      <div className="text-center">
        <h1 className="public-title">Plans</h1>
        <Button asChild className="mt-5"><Link href="/billing">View recurring plans and billing</Link></Button>
        <p className="mt-4 text-lg text-muted-foreground">Choose a plan that fits how you manage your money.</p>
      </div>
      <div className="mt-12 grid gap-4 md:grid-cols-3">
        {PLANS.map((plan) => {
          const isLoading = loadingPlanId === plan.id;
          return (
            <article key={plan.id} className="relative flex min-h-80 flex-col rounded-2xl border bg-card p-6">
              <h2 className="text-xl font-semibold">{plan.name}</h2>
              <p className="mt-4 text-4xl font-bold tracking-tight">
                <Link href={`/checkout/demo/${plan.id}`} tabIndex={-1} aria-label={`Preview ${plan.name} checkout`}>
                  {formatCurrencyINR(plan.priceInr, { maximumFractionDigits: 0 })}
                </Link>
                <span className="ml-1 text-sm font-medium tracking-normal text-muted-foreground"> / one-time payment</span>
              </p>
              <p className="mt-3 text-muted-foreground">{plan.description}</p>
              <ul className="mb-8 mt-5 space-y-2 text-sm">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-center gap-2"><Check aria-hidden="true" size={16} className="shrink-0 text-primary" />{feature}</li>
                ))}
              </ul>
              <Button asChild className="mt-auto w-full rounded-full">
                <Link href={`/checkout/demo/${plan.id}`} aria-label={`Try ${plan.name} demo checkout`}>Try demo checkout</Link>
              </Button>
              {enabled && <Button variant="link" className="relative z-10 mt-2" onClick={() => handleBuy(plan.id)} disabled={isLoading}>
                {isLoading ? "Redirecting…" : "Pay with Razorpay"}
              </Button>}
            </article>
          );
        })}
      </div>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button asChild variant="outline"><Link href="/checkout/demo/custom">Enter a custom amount</Link></Button>
        <Button asChild variant="link"><Link href="/">Back to home</Link></Button>
      </div>
    </div>
  );
}
