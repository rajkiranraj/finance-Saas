import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Banknote, Plus, ScanLine, Wallet } from "lucide-react";
import { AccountCard } from "./_components/account-card";
import { CreateAccountDrawer } from "@/components/create-account-drawer";
import { BudgetProgress } from "./_components/budget-progress";
import { CashFlow } from "./_components/cash-flow";
import { Button } from "@/components/ui/button";
import { DashboardOverview } from "./_components/transaction-overview";
import { readApi } from "@/lib/api/server";
import { cn, decimalFromPaise, formatCurrencyINR } from "@/lib/utils";

export default async function DashboardPage() {
  const { accounts, budget, currentExpenses, monthly, cashFlow, overview } = await readApi("dashboard/");
  const balance = accounts.reduce((sum, { balance: value }) => sum + BigInt(value.replace(".", "")), 0n);
  const kpis = [
    { label: "Total balance", amount: decimalFromPaise(balance), icon: Wallet, tone: "bg-[#f6e6d8]" },
    { label: "Monthly income", amount: monthly.totalIncome, icon: ArrowUpRight, tone: "bg-[#e7ede2]" },
    { label: "Monthly expenses", amount: monthly.totalExpenses, icon: ArrowDownRight, tone: "bg-[#f8e6de]" },
    { label: "Monthly net", amount: monthly.net, icon: Banknote, tone: "bg-[#f3eadd]" },
  ];
  return (
    <div className="space-y-8">
      <header className="workspace-panel flex flex-wrap items-end justify-between gap-5 bg-gradient-to-br from-card via-card to-[#f4decb]">
        <div className="workspace-page-heading !mb-0">
          <h1 id="dashboard-title">Dashboard</h1>
          <p>Review your balances, spending and monthly budget.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild className="rounded-full"><Link href="/transaction/create?receipt=1#receipt"><ScanLine aria-hidden="true" />Add with AI receipt</Link></Button>
          <Button asChild variant="outline" className="rounded-full"><Link href="/transaction/create"><Plus aria-hidden="true" />Add transaction</Link></Button>
        </div>
      </header>

      <div className="flex flex-wrap gap-3">
        <Button asChild variant="outline"><Link href="/onboarding">{accounts.length ? "Import CSV" : "Set up your ledger"}</Link></Button>
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map(({ label, amount, icon: Icon, tone }) => (
          <div key={label} className={cn("min-w-0 rounded-2xl border border-foreground/10 p-3 sm:p-5", tone)}>
            <dt className="text-sm text-muted-foreground">
              <span className="mb-3 grid size-9 place-items-center rounded-full bg-white/65"><Icon aria-hidden="true" size={18} /></span>
              {label}
            </dt>
            <dd className="mt-1 break-words text-lg font-semibold tracking-tight tabular-nums sm:text-2xl">{formatCurrencyINR(amount)}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <CashFlow periods={cashFlow} />
        <div className="min-w-0 space-y-4">
          <BudgetProgress initialBudget={budget} currentExpenses={currentExpenses} />
          <Button asChild variant="outline" className="w-full rounded-full"><Link href="/reports">Monthly reports and alerts <ArrowUpRight aria-hidden="true" /></Link></Button>
        </div>
      </div>

      <DashboardOverview accounts={accounts} overview={overview} />

      <section className="space-y-4" aria-labelledby="dashboard-accounts">
        <h2 id="dashboard-accounts" className="text-2xl font-semibold tracking-tight">Accounts</h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {accounts.map((account) => <AccountCard key={account.id} account={account} />)}
          <CreateAccountDrawer>
            <Button type="button" variant="outline" className="min-h-24 rounded-2xl border-dashed"><Plus aria-hidden="true" />Add New Account</Button>
          </CreateAccountDrawer>
        </div>
      </section>
    </div>
  );
}
