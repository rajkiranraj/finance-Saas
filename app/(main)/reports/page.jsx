import { readApi } from "@/lib/api/server";
import { formatCurrencyINR } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function Reports({ searchParams }) {
  const { month } = await searchParams;
  const valid = typeof month === "string" && /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(month) && month !== "9999-12";
  const [report, history] = await Promise.all([
    readApi("reports/monthly/" + (valid ? "?month=" + month : "")), readApi("notifications/"),
  ]);
  return <div className="space-y-6">
    <header className="workspace-page-heading"><h1>Monthly report</h1><p>Review income, expenses and budget notifications.</p></header>
    {month !== undefined && !valid && <p role="status" className="text-sm text-destructive">Choose a valid report month. The current month is shown below.</p>}
    <form className="workspace-panel flex flex-wrap items-end gap-3">
      <label className="text-sm">Report month<input className="block rounded border p-2" required type="month" name="month" defaultValue={report.month} /></label>
      <Button>View report</Button>
    </form>
    <Card><CardHeader><CardTitle>{report.month} · {report.transactionCount} transactions</CardTitle></CardHeader>
      <CardContent><dl className="grid gap-3 sm:grid-cols-3">
        {[["Income",report.totalIncome],["Expenses",report.totalExpenses],["Net",report.net]].map(([label, value]) =>
          <div key={label}><dt>{label}</dt><dd className="font-semibold">{formatCurrencyINR(value)}</dd></div>)}
      </dl></CardContent></Card>
    <Card><CardHeader><CardTitle>Spending by category</CardTitle></CardHeader><CardContent>
      {Object.keys(report.categories).length ? <ul>{Object.entries(report.categories).map(([name, amount]) =>
        <li key={name} className="flex justify-between border-b py-2"><span>{name}</span>{formatCurrencyINR(amount)}</li>)}</ul> : <p>No expenses for this month.</p>}
    </CardContent></Card>
    <Card><CardHeader><CardTitle>Notifications</CardTitle></CardHeader><CardContent>
      {history.length ? <ul>{history.map(event => <li key={event.id} className="border-b py-2">
        <strong>{event.period} · {event.kind === "alert" ? "Budget alert" : "Monthly report"}</strong>
        <p>{event.kind === "alert" ? `${formatCurrencyINR(event.payload.currentExpenses)} of ${formatCurrencyINR(event.payload.budget)} spent` :
          `Net ${formatCurrencyINR(event.payload.net)} across ${event.payload.transactionCount} transactions`}</p>
        {event.payload.insights?.map((item, i) => <p key={i}>AI observation · {item}</p>)}
      </li>)}</ul> : <p>No notifications yet.</p>}
    </CardContent></Card>
  </div>;
}
