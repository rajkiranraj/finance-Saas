import { mutate } from "@/lib/api/browser";
export const createAccount = (data, token) => mutate("accounts/", "POST", data, token);
