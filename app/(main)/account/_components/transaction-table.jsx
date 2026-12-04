"use client";

import { useState, useEffect, useTransition } from "react";
import {
  ChevronDown,
  ChevronUp,
  MoreHorizontal,
  Trash,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Clock,
  Download,
} from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Badge } from "@/components/ui/badge";
import { cn, formatCurrencyINR } from "@/lib/utils";
import { categoryColors } from "@/data/categories";
import { bulkDeleteTransactions } from "@/actions/account";
import useFetch from "@/hooks/use-fetch";
import { useSessionToken } from "@/components/clerk-session";
import { signInFor } from "@/lib/auth/return-to";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

const ITEMS_PER_PAGE = 10;

const RECURRING_INTERVALS = {
  DAILY: "Daily",
  WEEKLY: "Weekly",
  MONTHLY: "Monthly",
  YEARLY: "Yearly",
};

export function TransactionTable({ accountId, ledger, filters }) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [pending, startTransition] = useTransition();
  const [exporting, setExporting] = useState(false);
  const pathname = usePathname();
  const query = useSearchParams();
  const router = useRouter();
  const getToken = useSessionToken();
  const { results: paginatedTransactions, page: currentPage, count } = ledger;
  const totalPages = Math.max(1, Math.ceil(count / ITEMS_PER_PAGE));
  const sort = filters.sort || "-date";
  const sortConfig = { field: sort.replace(/^-/, ""), direction: sort.startsWith("-") ? "desc" : "asc" };

  function navigate(updates) {
    const params = new URLSearchParams(query);
    for (const [key, value] of Object.entries(updates)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    setSelectedIds([]);
    startTransition(() => router.replace(pathname + "?" + params, { scroll: false }));
  }

  function handleSort(field) {
    navigate({ sort: sort === field ? "-" + field : field, page: "" });
  }

  const handleSelect = (id) => {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
  };

  const handleSelectAll = () => {
    setSelectedIds((current) =>
      current.length === paginatedTransactions.length
        ? []
        : paginatedTransactions.map((t) => t.id)
    );
  };

  const {
    loading: deleteLoading,
    fn: deleteFn,
    data: deleted,
  } = useFetch(bulkDeleteTransactions);

  const confirmDelete = (ids) => {
    if (
      !window.confirm(
        `Are you sure you want to delete ${ids.length} transaction(s)?`
      )
    )
      return;

    deleteFn(ids);
  };

  useEffect(() => {
    if (deleted && !deleteLoading) {
      setSelectedIds([]);
      toast.success("Transactions deleted successfully");
    }
  }, [deleted, deleteLoading]);

  function submitFilters(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const next = Object.fromEntries(fields);
    if (next.fromDate && next.throughDate && next.fromDate > next.throughDate) {
      toast.error("End date must be on or after start date.");
      return;
    }
    navigate({ ...next, page: "" });
  }

  async function exportTransactions() {
    setExporting(true);
    try {
      const params = new URLSearchParams({ ...filters, accountId });
      params.delete("page");
      const token = await getToken();
      const response = await fetch("/api/v1/transactions/export/?" + params, {
        headers: token ? { Authorization: "Bearer " + token } : {}, cache: "no-store",
      });
      if (response.status === 401) {
        window.location.assign(signInFor(pathname + window.location.search));
        return;
      }
      if (!response.ok) throw new Error("Could not export the filtered transactions.");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "welthiq-transactions.csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-4" aria-busy={pending}>
      <form className="workspace-panel grid gap-3 sm:grid-cols-2 lg:grid-cols-3" onSubmit={submitFilters}>
        <label className="text-sm">Search transactions
          <Input name="search" className="mt-1" placeholder="Search transactions..." maxLength={255} defaultValue={filters.search} />
        </label>
        <label className="text-sm">From date<Input name="fromDate" type="date" className="mt-1" defaultValue={filters.fromDate} /></label>
        <label className="text-sm">Through date<Input name="throughDate" type="date" className="mt-1" defaultValue={filters.throughDate} /></label>
        <label className="text-sm">Transaction type
          <select name="type" className="mt-1 block h-9 w-full rounded-lg border bg-card px-2" defaultValue={filters.type || ""}>
            <option value="">All types</option><option value="INCOME">Income</option><option value="EXPENSE">Expense</option>
          </select>
        </label>
        <label className="text-sm">Recurrence
          <select name="recurring" className="mt-1 block h-9 w-full rounded-lg border bg-card px-2" defaultValue={filters.recurring || ""}>
            <option value="">All transactions</option><option value="true">Recurring only</option><option value="false">One-time only</option>
          </select>
        </label>
        <div className="flex flex-wrap items-end gap-2">
          <Button disabled={pending} type="submit">Apply filters</Button>
          <Button disabled={pending} variant="ghost" type="reset" onClick={() => navigate({ search: "", type: "", recurring: "", fromDate: "", throughDate: "", page: "" })}>Clear filters</Button>
        </div>
      </form>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground" role="status">{count} matching {count === 1 ? "transaction" : "transactions"}</p>
        <div className="flex flex-wrap gap-2">
          {selectedIds.length > 0 && <Button variant="destructive" size="sm" disabled={pending || deleteLoading} onClick={() => confirmDelete(selectedIds)}><Trash aria-hidden="true" /> Delete Selected ({selectedIds.length})</Button>}
          <Button variant="outline" size="sm" onClick={exportTransactions} disabled={!count || exporting || pending}><Download aria-hidden="true" /> {exporting ? "Exporting…" : "Export CSV"}</Button>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[50px]">
                <Checkbox
                  checked={
                    selectedIds.length === paginatedTransactions.length &&
                    paginatedTransactions.length > 0
                  }
                  aria-label="Select transactions on this page"
                  onCheckedChange={handleSelectAll}
                />
              </TableHead>
              <TableHead aria-sort={sortConfig.field === "date" ? (sortConfig.direction === "asc" ? "ascending" : "descending") : "none"}>
                <button type="button" className="inline-flex items-center gap-1" disabled={pending} onClick={() => handleSort("date")}>
                  Date
                  {sortConfig.field === "date" && (sortConfig.direction === "asc" ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />)}
                </button>
              </TableHead>
              <TableHead>Description</TableHead>
              <TableHead aria-sort={sortConfig.field === "category" ? (sortConfig.direction === "asc" ? "ascending" : "descending") : "none"}>
                <button type="button" className="inline-flex items-center gap-1" disabled={pending} onClick={() => handleSort("category")}>
                  Category
                  {sortConfig.field === "category" && (sortConfig.direction === "asc" ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />)}
                </button>
              </TableHead>
              <TableHead aria-sort={sortConfig.field === "amount" ? (sortConfig.direction === "asc" ? "ascending" : "descending") : "none"}>
                <button type="button" className="inline-flex items-center gap-1" disabled={pending} onClick={() => handleSort("amount")}>
                  Amount
                  {sortConfig.field === "amount" && (sortConfig.direction === "asc" ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />)}
                </button>
              </TableHead>
              <TableHead>Recurring</TableHead>
              <TableHead className="w-[50px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginatedTransactions.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="text-center text-muted-foreground"
                >
                  No transactions found
                </TableCell>
              </TableRow>
            ) : (
              paginatedTransactions.map((transaction) => (
                <TableRow key={transaction.id}>
                  <TableCell>
                    <Checkbox
                      checked={selectedIds.includes(transaction.id)}
                      aria-label={`Select transaction ${transaction.description || transaction.category}`}
                      onCheckedChange={() => handleSelect(transaction.id)}
                    />
                  </TableCell>
                  <TableCell>
                    {format(new Date(transaction.calendarDate + "T12:00:00"), "PP")}
                  </TableCell>
                  <TableCell>{transaction.description}</TableCell>
                  <TableCell className="capitalize">
                    <span
                      style={{
                        borderInlineStart: `3px solid ${categoryColors[transaction.category] || "currentColor"}`,
                      }}
                      className="rounded bg-secondary px-2 py-1 text-sm text-secondary-foreground"
                    >
                      {transaction.category}
                    </span>
                  </TableCell>
                  <TableCell
                    className={cn(
                      "text-right font-medium",
                      transaction.type === "EXPENSE"
                        ? "text-red-700"
                        : "text-green-700"
                    )}
                  >
                    {transaction.type === "EXPENSE" ? "-" : "+"}
                    {formatCurrencyINR(transaction.amount)}
                  </TableCell>
                  <TableCell>
                    {transaction.isRecurring ? (
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger>
                            <Badge
                              variant="secondary"
                              className="gap-1 bg-purple-100 text-purple-700 hover:bg-purple-200"
                            >
                              <RefreshCw className="h-3 w-3" />
                              {
                                RECURRING_INTERVALS[
                                  transaction.recurringInterval
                                ]
                              }
                            </Badge>
                          </TooltipTrigger>
                          <TooltipContent>
                            <div className="text-sm">
                              <div className="font-medium">Next Date:</div>
                              <div>
                                {transaction.nextRecurringDate ? format(new Date(transaction.nextRecurringDate), "PPP") : "Requires review"}
                              </div>
                            </div>
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    ) : (
                      <Badge variant="outline" className="gap-1">
                        <Clock className="h-3 w-3" />
                        One-time
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" className="h-8 w-8 p-0" aria-label="Transaction actions">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onClick={() =>
                            router.push(
                              `/transaction/create?edit=${transaction.id}`
                            )
                          }
                        >
                          Edit
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          className="text-destructive"
                          disabled={deleteLoading}
                          onSelect={() => confirmDelete([transaction.id])}
                        >
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={() => navigate({ page: String(currentPage - 1) })}
            aria-label="Previous page"
            disabled={pending || currentPage === 1}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-sm">
            Page {currentPage} of {totalPages}
          </span>
          <Button
            variant="outline"
            size="icon"
            onClick={() => navigate({ page: String(currentPage + 1) })}
            aria-label="Next page"
            disabled={pending || currentPage === totalPages}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  );
}
