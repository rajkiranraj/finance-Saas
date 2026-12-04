import { mutate } from "@/lib/api/browser";
export const updateDefaultAccount = (id, token) => mutate(`accounts/${id}/set-default/`, "POST", undefined, token);
export const bulkDeleteTransactions = (ids, token) => mutate("transactions/bulk-delete/", "POST", { ids }, token);
