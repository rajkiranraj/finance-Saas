"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { decimalFromPaise, formatCurrencyINR } from "@/lib/utils";

const DATE_RANGES = {
  "7D": { label: "Last 7 Days", days: 7 },
  "1M": { label: "Last Month", days: 30 },
  "3M": { label: "Last 3 Months", days: 90 },
  "6M": { label: "Last 6 Months", days: 180 },
  ALL: { label: "All Time", days: null },
};

export function AccountChart({ points, range }) {
  const router = useRouter();
  const pathname = usePathname();
  const query = useSearchParams();
  const totals = points.reduce((total, day) => ({
    income: total.income + BigInt(day.income.replace(".", "")),
    expense: total.expense + BigInt(day.expense.replace(".", "")),
  }), { income: 0n, expense: 0n });

  function changeRange(value) {
    const params = new URLSearchParams(query);
    params.set("range", value);
    router.replace(pathname + "?" + params, { scroll: false });
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-7">
        <CardTitle className="text-base font-normal">
          Transaction Overview
        </CardTitle>
        <Select value={range} onValueChange={changeRange}>
          <SelectTrigger aria-label="Activity range" className="w-[140px]">
            <SelectValue placeholder="Select range" />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(DATE_RANGES).map(([key, { label }]) => (
              <SelectItem key={key} value={key}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent>
        <div className="mb-6 flex flex-wrap justify-around gap-3 break-words text-sm">
          <div className="text-center">
            <p className="text-muted-foreground">Total Income</p>
            <p className="text-lg font-bold text-green-700">
              {formatCurrencyINR(decimalFromPaise(totals.income))}
            </p>
          </div>
          <div className="text-center">
            <p className="text-muted-foreground">Total Expenses</p>
            <p className="text-lg font-bold text-red-700">
              {formatCurrencyINR(decimalFromPaise(totals.expense))}
            </p>
          </div>
          <div className="text-center">
            <p className="text-muted-foreground">Net</p>
            <p
              className={`text-lg font-bold ${
                totals.income - totals.expense >= 0
                  ? "text-green-700"
                  : "text-red-700"
              }`}
            >
              {formatCurrencyINR(decimalFromPaise(totals.income - totals.expense))}
            </p>
          </div>
        </div>
        {points.length ? <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={points.map(day => ({ ...day, date: range === "ALL" ? day.date.slice(0, 7) : day.date, income: Number(day.income), expense: Number(day.expense) }))}
              margin={{ top: 10, right: 10, left: 10, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="date"
                fontSize={12}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                fontSize={12}
                tickLine={false}
                axisLine={false}
                tickFormatter={(value) =>
                  formatCurrencyINR(value, { maximumFractionDigits: 0 })
                }
              />
              <Tooltip
                formatter={(value) => [formatCurrencyINR(value), undefined]}
                contentStyle={{
                  backgroundColor: "hsl(var(--popover))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: "var(--radius)",
                }}
              />
              <Legend />
              <Bar
                dataKey="income"
                name="Income"
                fill="#49715a"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="expense"
                name="Expense"
                fill="#ad3c14"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div> : <p className="py-8 text-center text-sm text-muted-foreground">No activity in this period.</p>}
      </CardContent>
    </Card>
  );
}
