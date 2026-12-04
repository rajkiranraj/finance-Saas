"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrencyINR } from "@/lib/utils";

export function CashFlow({ periods }) {
  const data = periods.map(({ month, income, expenses }) => ({
    month, Income: Number(income), Expenses: Number(expenses),
  }));
  const monthName = (month) => new Date(month + "-15T12:00:00").toLocaleString("en-IN", { month: "short" });

  return (
    <Card className="min-w-0 rounded-2xl shadow-sm">
      <CardHeader>
        <CardTitle>Cash flow</CardTitle>
        <p className="text-sm text-muted-foreground">Income and expenses across all accounts over the last six months.</p>
      </CardHeader>
      <CardContent>
        {data.some(({ Income, Expenses }) => Income || Expenses) ? (
          <>
            <div className="mb-3 flex gap-4 text-sm" aria-hidden="true">
              <span><i className="mr-2 inline-block size-2.5 rounded-full bg-[#49715a]" />Income</span>
              <span><i className="mr-2 inline-block size-2.5 rounded-full bg-[#b54a23]" />Expenses</span>
            </div>
            <div className="h-56 min-w-0 sm:h-72" aria-hidden="true">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} barGap={4}>
                  <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 4" />
                  <XAxis dataKey="month" tickFormatter={monthName} axisLine={false} tickLine={false} fontSize={12} />
                  <YAxis hide />
                  <Tooltip labelFormatter={monthName} formatter={(value) => formatCurrencyINR(value)} cursor={{ fill: "hsl(var(--accent))" }} />
                  <Bar dataKey="Income" fill="#49715a" radius={[5, 5, 0, 0]} maxBarSize={26} isAnimationActive={false} />
                  <Bar dataKey="Expenses" fill="#b54a23" radius={[5, 5, 0, 0]} maxBarSize={26} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-muted-foreground">View monthly amounts</summary>
              <dl className="mt-3 grid gap-2">
                {data.map(({ month, Income, Expenses }) => (
                  <div key={month} className="flex flex-wrap justify-between gap-x-4 border-b pb-2">
                    <dt>{monthName(month)}</dt><dd>{formatCurrencyINR(Income)} income · {formatCurrencyINR(Expenses)} expenses</dd>
                  </div>
                ))}
              </dl>
            </details>
          </>
        ) : (
          <p className="rounded-xl bg-muted p-6 text-sm text-muted-foreground">Record a transaction to see the monthly trend.</p>
        )}
      </CardContent>
    </Card>
  );
}
