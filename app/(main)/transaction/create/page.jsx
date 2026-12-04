import Link from "next/link";
import { notFound } from "next/navigation";
import { readApi } from "@/lib/api/server";
import { defaultCategories } from "@/data/categories";
import { AddTransactionForm } from "../_components/transaction-form";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export default async function AddTransactionPage({ searchParams }) {
  const { edit, account, receipt } = await searchParams;
  if (edit !== undefined && (typeof edit !== "string" || !uuid.test(edit))) notFound();

  const [accounts, capabilities, initialData, rules] = await Promise.all([
    readApi("accounts/"),
    readApi("capabilities/"),
    edit ? readApi(`transactions/${edit}/`) : null,
    edit ? [] : readApi("category-rules/"),
  ]);
  const selected = accounts.find((item) => item.id === account);
  const cancelHref = initialData ? `/account/${initialData.accountId}` : selected ? `/account/${selected.id}` : "/dashboard";

  return (
    <section className="mx-auto max-w-3xl" aria-labelledby="transaction-title">
      <header className="workspace-page-heading">
        <Link href={cancelHref} className="workspace-back">Back to {cancelHref === "/dashboard" ? "dashboard" : "account"}</Link>
        <h1 id="transaction-title">{initialData ? "Edit transaction" : "Add transaction"}</h1>
        <p>{initialData ? "Update the details for this entry." : "Record spending or income in your ledger."}</p>
      </header>
      <AddTransactionForm
        key={initialData?.id ?? selected?.id ?? "new"}
        accounts={accounts}
        capabilities={capabilities}
        categories={defaultCategories}
        initialAccountId={selected?.id}
        initialData={initialData}
        rules={rules}
        receiptMode={receipt === "1"}
        cancelHref={cancelHref}
      />
    </section>
  );
}
