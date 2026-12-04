import { z } from "zod";

export const accountSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(255),
  type: z.enum(["CURRENT", "SAVINGS"]),
  balance: z.string().regex(/^-?\d+(?:\.\d{1,2})?$/, "Enter a balance with up to two decimal places"),
  isDefault: z.boolean().default(false),
});

export const transactionSchema = z
  .object({
    type: z.enum(["INCOME", "EXPENSE"]),
    amount: z.string().regex(/^\d+(?:\.\d{1,2})?$/, "Enter an amount with up to two decimal places").refine(v => Number(v) > 0, "Amount must be positive"),
    description: z.string().max(4000).optional(),
    date: z.date({ error: "Choose a transaction date" }),
    accountId: z.string().min(1, "Account is required"),
    category: z.string().min(1, "Category is required"),
    isRecurring: z.boolean().default(false),
    recurringInterval: z
      .enum(["DAILY", "WEEKLY", "MONTHLY", "YEARLY"])
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.isRecurring && !data.recurringInterval) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Recurring interval is required for recurring transactions",
        path: ["recurringInterval"],
      });
    }
  });
