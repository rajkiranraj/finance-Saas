import { signInFor } from "@/lib/auth/return-to";

export async function api(path, method = "GET", body, token) {
  const headers = token ? { Authorization: "Bearer " + token } : {};
  const multipart = body instanceof FormData;
  if (body !== undefined && !multipart) headers["Content-Type"] = "application/json";
  const response = await fetch("/api/v1/" + path, {
    method, headers, body: multipart ? body : JSON.stringify(body), credentials: "omit",
    cache: "no-store", signal: AbortSignal.timeout(35000),
  });
  const result = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401) {
      // Never navigate repeatedly from the sign-in page itself. A stale Clerk
      // token or a temporarily unavailable API used to create an assign loop.
      const target = signInFor(window.location.pathname + window.location.search);
      const alreadyOnSignIn = window.location.pathname.startsWith("/sign-in");
      const redirectKey = "welthiq-auth-redirect";
      if (!alreadyOnSignIn && !sessionStorage.getItem(redirectKey)) {
        sessionStorage.setItem(redirectKey, "1");
        window.location.replace(target);
      }
    }
    const field = Object.values(result?.fields || {})[0];
    throw new Error(Array.isArray(field) ? field[0] : result?.message || "The request failed.");
  }
  return result;
}

export async function mutate(path, method, data, token) {
  return { success: true, data: await api(path, method, data, token) };
}
