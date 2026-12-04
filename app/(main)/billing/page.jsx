import { readApi } from "@/lib/api/server";
import BillingPanel from "./panel";

export default async function BillingPage() {
  const billing = await readApi("billing/");
  return (
    <section className="space-y-6">
      <header className="workspace-page-heading">
        <h1>Billing</h1>
        <p>Review your plan, receipt scan usage and payments.</p>
      </header>
      <BillingPanel billing={billing} />
    </section>
  );
}
