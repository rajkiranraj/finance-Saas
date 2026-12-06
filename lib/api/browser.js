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
    if (response.status === 401) throw new Error("The finance service could not verify your session. Sign in again and retry.");
    const field = Object.values(result?.fields || {})[0];
    throw new Error(Array.isArray(field) ? field[0] : result?.message || "The request failed.");
  }
  return result;
}

export async function mutate(path, method, data, token) {
  return { success: true, data: await api(path, method, data, token) };
}
