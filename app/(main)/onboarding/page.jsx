import Link from "next/link";
import { Button } from "@/components/ui/button";
import { CreateAccountDrawer } from "@/components/create-account-drawer";
import { readApi } from "@/lib/api/server";
import { BudgetProgress } from "../dashboard/_components/budget-progress";
import CsvImport from "./csv-import";

export default async function OnboardingPage() {
  const [accounts, budget] = await Promise.all([readApi("accounts/"), readApi("budget/")]);
  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <header className="workspace-page-heading"><h1>Set up your ledger</h1><p>Add an account, bring in existing transactions, and set a spending budget.</p></header>
      <section className="workspace-panel space-y-3">
        <h2 className="text-xl font-semibold">Create an account</h2>
        {accounts.length > 0 && <p>{accounts.length} {accounts.length === 1 ? "account" : "accounts"} ready.</p>}
        <CreateAccountDrawer><Button type="button" variant="outline">Add account</Button></CreateAccountDrawer>
      </section>
      <CsvImport accounts={accounts} />
      <BudgetProgress initialBudget={budget.budget} currentExpenses={budget.currentExpenses} />
      <Button asChild><Link href="/dashboard">Open dashboard</Link></Button>
    </section>
  );
}
