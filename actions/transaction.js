import { api, mutate } from "@/lib/api/browser";
export const createTransaction = (data, token) => mutate("transactions/", "POST", data, token);
export const updateTransaction = (id, data, token) => mutate(`transactions/${id}/`, "PATCH", data, token);
export const scanReceipt = (file, token) => {
  const form = new FormData();
  form.append("file", file);
  return api("receipts/scan/", "POST", form, token);
};
