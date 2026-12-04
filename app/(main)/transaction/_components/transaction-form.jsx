"use client";

import { useCallback, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarIcon } from "lucide-react";
import { format } from "date-fns";
import { useRouter } from "next/navigation";
import useFetch from "@/hooks/use-fetch";
import Link from "next/link";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { CreateAccountDrawer } from "@/components/create-account-drawer";
import { cn, formatCurrencyINR } from "@/lib/utils";
import { createTransaction, updateTransaction } from "@/actions/transaction";
import { transactionSchema } from "@/app/lib/schema";
import { ReceiptScanner } from "./recipt-scanner";

export function AddTransactionForm({
  accounts, capabilities, rules,
  categories,
  initialAccountId, cancelHref, receiptMode,
  initialData = null,
}) {
  const router = useRouter();
  const editMode = Boolean(initialData);
  const [addedAccount, setAddedAccount] = useState(null);
  const availableAccounts = addedAccount && !accounts.some(({ id }) => id === addedAccount.id) ? [...accounts, addedAccount] : accounts;

  const {
    register,
    handleSubmit,
    formState: { errors },
    watch,
    setValue,

  } = useForm({
    resolver: zodResolver(transactionSchema),
    defaultValues:
      editMode && initialData
        ? {
            type: initialData.type,
            amount: initialData.amount.toString(),
            description: initialData.description,
            accountId: initialData.accountId,
            category: initialData.category,
            date: new Date(initialData.calendarDate + "T12:00:00"),
            isRecurring: initialData.isRecurring,
            ...(initialData.recurringInterval && {
              recurringInterval: initialData.recurringInterval,
            }),
          }
        : {
            type: "EXPENSE",
            amount: "",
            description: "",
            accountId: initialAccountId ?? accounts.find((ac) => ac.isDefault)?.id ?? accounts[0]?.id ?? "",
            category: "",
            date: new Date(),
            isRecurring: false,
          },
  });

  const {
    loading: transactionLoading,
    fn: transactionFn,
    error: transactionError,
  } = useFetch(editMode ? updateTransaction : createTransaction);

  const onSubmit = async (data) => {
    const formData = {
      ...data,
      recurringInterval: data.isRecurring ? data.recurringInterval : null,
      date: editMode && format(data.date, "yyyy-MM-dd") === initialData.calendarDate ? initialData.date : format(data.date, "yyyy-MM-dd") + "T12:00:00",
    };

    const result = editMode ? await transactionFn(initialData.id, formData) : await transactionFn(formData);
    if (result?.success) {
      toast.success(editMode ? "Transaction updated successfully" : "Transaction created successfully");
      router.replace(`/account/${result.data.accountId}`);
    }
  };

  const handleScanComplete = useCallback(
    (scannedData) => {
      if (scannedData) {
        setValue("type", "EXPENSE", { shouldDirty: true });
        if (scannedData.amount !== undefined && scannedData.amount !== null) {
          setValue("amount", scannedData.amount.toString());
        }

        if (scannedData.date) {
          const parsed = new Date(scannedData.date + "T12:00:00");
          if (!Number.isNaN(parsed.getTime())) {
            setValue("date", parsed);
          }
        }

        if (scannedData.description)
          setValue("description", scannedData.description);
        setValue("category", scannedData.category || "");
      }
    },
    [setValue]
  );

  const type = watch("type");
  const isRecurring = watch("isRecurring");
  const date = watch("date");

  const filteredCategories = categories.filter(
    (category) => category.type === type
  );

  const description = (watch("description") || "").toLowerCase().trim().replace(/\s+/g, " ");
  const category = watch("category");
  const suggestion = !editMode && !category && rules.reduce((best, rule) => (
    rule.enabled && rule.type === type && description.includes(rule.phrase) && (!best || rule.phrase.length > best.phrase.length)
      ? rule : best
  ), null);

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="workspace-panel space-y-6" noValidate>
      {/* Receipt Scanner - Only show in create mode */}
      {!editMode && <ReceiptScanner enabled={capabilities.receiptScanning} provider={capabilities.receiptProvider} highlighted={receiptMode} onScanComplete={handleScanComplete} />}

      {transactionError && <p className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive" role="alert">{transactionError.message}</p>}
      {!availableAccounts.length && <p className="rounded-lg bg-secondary p-3 text-sm">Create an account before recording your first transaction.</p>}

      {/* Type */}
      <div className="space-y-2">
        <label htmlFor="transaction-type" className="text-sm font-medium">Type</label>
        <Select
          onValueChange={(value) => { setValue("type", value); setValue("category", ""); }}
          value={type}
        >
          <SelectTrigger id="transaction-type">
            <SelectValue placeholder="Select type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="EXPENSE">Expense</SelectItem>
            <SelectItem value="INCOME">Income</SelectItem>
          </SelectContent>
        </Select>
        {errors.type && (
          <p className="text-sm text-red-700">{errors.type.message}</p>
        )}
      </div>

      {/* Amount and Account */}
      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-2">
          <label htmlFor="transaction-amount" className="text-sm font-medium">Amount</label>
          <Input
            id="transaction-amount"
            inputMode="decimal"
            aria-invalid={Boolean(errors.amount)}
            type="text"
            placeholder="0.00"
            {...register("amount")}
          />
          {errors.amount && (
            <p className="text-sm text-red-700">{errors.amount.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <label htmlFor="transaction-account" className="text-sm font-medium">Account</label>
          <Select
            onValueChange={(value) => setValue("accountId", value)}
            value={watch("accountId") || ""}
          >
            <SelectTrigger id="transaction-account">
              <SelectValue placeholder="Select account" />
            </SelectTrigger>
            <SelectContent>
              {availableAccounts.map((account) => (
                <SelectItem key={account.id} value={account.id}>
                  {account.name} ({formatCurrencyINR(account.balance)})
                </SelectItem>
              ))}

            </SelectContent>
          </Select>
          <CreateAccountDrawer onCreated={(account) => {
            setAddedAccount(account);
            setValue("accountId", account.id, { shouldValidate: true });
          }}>
            <Button type="button" variant="outline" size="sm">Create account</Button>
          </CreateAccountDrawer>
          {errors.accountId && (
            <p className="text-sm text-red-700">{errors.accountId.message}</p>
          )}
        </div>
      </div>

      {/* Category */}
      <div className="space-y-2">
        <label htmlFor="transaction-category" className="text-sm font-medium">Category</label>
        <Select
          onValueChange={(value) => setValue("category", value)}
          value={watch("category") || ""}
        >
          <SelectTrigger id="transaction-category">
            <SelectValue placeholder="Select category" />
          </SelectTrigger>
          <SelectContent>
            {watch("category") && !filteredCategories.some(({ id }) => id === watch("category")) && (
              <SelectItem value={watch("category")}>{watch("category")}</SelectItem>
            )}
            {filteredCategories.map((category) => (
              <SelectItem key={category.id} value={category.id}>
                {category.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {errors.category && (
          <p className="text-sm text-red-700">{errors.category.message}</p>
        )}
      </div>

      {/* Date */}
      <div className="space-y-2">
        <label htmlFor="transaction-date" className="text-sm font-medium">Date</label>
        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              id="transaction-date"
              variant="outline"
              className={cn(
                "w-full pl-3 text-left font-normal",
                !date && "text-muted-foreground"
              )}
            >
              {date ? format(date, "PPP") : <span>Pick a date</span>}
              <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar
              mode="single"
              selected={date}
              onSelect={(date) => { if (date) setValue("date", date, { shouldValidate: true }); }}
              disabled={(date) =>
                date > new Date() || date < new Date("1900-01-01")
              }
              initialFocus
            />
          </PopoverContent>
        </Popover>
        {errors.date && (
          <p className="text-sm text-red-700">{errors.date.message}</p>
        )}
      </div>

      {/* Description */}
      <div className="space-y-2">
        <label htmlFor="transaction-description" className="text-sm font-medium">Description</label>
        <Input id="transaction-description" maxLength={4000} placeholder="Enter description" {...register("description")} />
        {errors.description && (
          <p className="text-sm text-red-700">{errors.description.message}</p>
        )}
      </div>

      {suggestion && <div className="flex flex-wrap items-center gap-3 rounded-xl bg-secondary p-3 text-sm">
        <p>Suggested category: <strong>{filteredCategories.find(item => item.id === suggestion.category)?.name || suggestion.category}</strong></p>
        <Button size="sm" variant="outline" type="button" onClick={() => setValue("category", suggestion.category, { shouldDirty: true, shouldValidate: true })}>Apply suggestion</Button>
      </div>}

      {/* Recurring Toggle */}
      <div className="flex flex-row items-center justify-between rounded-lg border p-4">
        <div className="space-y-0.5">
          <label htmlFor="transaction-recurring" className="text-base font-medium">Recurring Transaction</label>
          <div className="text-sm text-muted-foreground">
            Set up a recurring schedule for this transaction
          </div>
        </div>
        <Switch
          id="transaction-recurring"
          checked={isRecurring}
          onCheckedChange={(checked) => setValue("isRecurring", checked)}
        />
      </div>

      {/* Recurring Interval */}
      {isRecurring && (
        <div className="space-y-2">
          <label htmlFor="transaction-interval" className="text-sm font-medium">Recurring Interval</label>
          <Select
            onValueChange={(value) => setValue("recurringInterval", value)}
            value={watch("recurringInterval") || ""}
          >
            <SelectTrigger id="transaction-interval">
              <SelectValue placeholder="Select interval" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="DAILY">Daily</SelectItem>
              <SelectItem value="WEEKLY">Weekly</SelectItem>
              <SelectItem value="MONTHLY">Monthly</SelectItem>
              <SelectItem value="YEARLY">Yearly</SelectItem>
            </SelectContent>
          </Select>
          {errors.recurringInterval && (
            <p className="text-sm text-red-700">
              {errors.recurringInterval.message}
            </p>
          )}
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-4">
        <Button asChild variant="outline" className="w-full">
          <Link href={cancelHref}>Cancel</Link>
        </Button>
        <Button type="submit" className="w-full" disabled={transactionLoading || !availableAccounts.length}>
          {transactionLoading ? (
            <>{editMode ? "Updating..." : "Creating..."}</>
          ) : editMode ? (
            "Update Transaction"
          ) : (
            "Create Transaction"
          )}
        </Button>
      </div>
    </form>
  );
}
