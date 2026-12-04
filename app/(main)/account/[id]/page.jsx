import Link from "next/link";
import { Button } from "@/components/ui/button";
import { readApi } from "@/lib/api/server";
import { TransactionTable } from "../_components/transaction-table";
import { notFound } from "next/navigation";
import { AccountChart } from "../_components/account-chart";
import { formatCurrencyINR } from "@/lib/utils";

export default async function AccountPage({ params, searchParams }) {
  const { id } = await params;
  const query = await searchParams;
  const filters = new URLSearchParams({ accountId: id, pageSize: "10" });
  for (const key of ["fromDate", "throughDate"]) {
    const value = query[key];
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number(value.slice(0, 4)) < 9999 && !Number.isNaN(Date.parse(value))) {
      const normalized = new Date(value).toISOString().slice(0, 10);
      if (normalized === value && !value.startsWith("0000")) filters.set(key, value);
    }
  }
  if (filters.has("fromDate") && filters.has("throughDate") && filters.get("fromDate") > filters.get("throughDate")) {
    filters.delete("throughDate");
  }
  if (typeof query.search === "string" && query.search.trim()) filters.set("search", query.search.trim().slice(0, 255));
  if (["INCOME", "EXPENSE"].includes(query.type)) filters.set("type", query.type);
  if (["true", "false"].includes(query.recurring)) filters.set("recurring", query.recurring);
  if (["date", "-date", "category", "-category", "amount", "-amount"].includes(query.sort)) filters.set("sort", query.sort);
  if (typeof query.page === "string" && /^[1-9]\d{0,6}$/.test(query.page)) filters.set("page", query.page);
  const range = ["7D", "1M", "3M", "6M", "ALL"].includes(query.range) ? query.range : "1M";
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) notFound();
  const [account, ledger, points] = await Promise.all([
    readApi(`accounts/${id}/`),
    readApi("transactions/?" + filters),
    readApi(`accounts/${id}/activity/?range=${range}`),
  ]);
  filters.delete("accountId");
  filters.delete("pageSize");
  filters.set("page", String(ledger.page));

  return (
    <div className="space-y-8">
      <div className="workspace-page-heading flex flex-wrap gap-5 justify-between">
        <div>
          <h1 className="break-words">
            {account.name}
          </h1>
          <p className="text-muted-foreground">
            {account.type.charAt(0) + account.type.slice(1).toLowerCase()}{" "}
            Account
          </p>
        </div>

        <div className="text-right pb-2">
          <div className="text-xl sm:text-2xl font-bold">
            {formatCurrencyINR(account.balance)}
          </div>
          <p className="text-sm text-muted-foreground">
            {account._count.transactions} Transactions
          </p>
          <Button asChild className="mt-3"><Link href={`/transaction/create?account=${id}`}>Add transaction</Link></Button>
        </div>
      </div>

      <AccountChart points={points} range={range} />
      <TransactionTable key={filters.toString()} accountId={id} ledger={ledger} filters={Object.fromEntries(filters)} />
    </div>
  );
}
