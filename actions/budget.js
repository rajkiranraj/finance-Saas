import { mutate } from "@/lib/api/browser";
export const updateBudget = (amount, token) => mutate("budget/", "PUT", { amount }, token);
