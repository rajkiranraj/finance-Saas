import { readApi } from "@/lib/api/server";
import GoalsPanel from "./panel";

export default async function GoalsPage() {
  const [accounts, goals] = await Promise.all([readApi("accounts/"), readApi("goals/")]);
  return (
    <section className="space-y-6">
      <header className="workspace-page-heading">
        <h1>Savings goals</h1>
        <p>Set a target for an account and track progress from its current balance.</p>
      </header>
      <GoalsPanel accounts={accounts} goals={goals} />
    </section>
  );
}
