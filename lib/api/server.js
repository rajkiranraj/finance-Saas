import "server-only";
import { auth } from "@clerk/nextjs/server";
import { clerkConfigured } from "@/lib/auth/config";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";

export const session = cache(async () => {
  if (!clerkConfigured()) return null;
  const state = await auth();
  return state.userId ? state : null;
});

export async function readApi(path) {
  const state = await session();
  const token = await state?.getToken();
  if (!token && path !== "capabilities/") redirect("/sign-in");
  const response = await fetch(new URL("/api/v1/" + path, process.env.DJANGO_INTERNAL_URL || "http://127.0.0.1:8000"), {
    headers: { ...(token && { Authorization: "Bearer " + token }), ...(process.env.APP_MODE === "cloud" && { "X-Forwarded-Proto": "https" }) },
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(18000),
  });
  if (response.status === 401) {
    // Clerk can still have an active browser session while Django rejects it.
    // Sending that session to Clerk sign-in would bounce it back here.
    console.warn("Finance API rejected the signed-in Clerk session.");
    throw new Error("The finance service could not verify your session.");
  }
  if (response.status === 403 || response.status === 409) redirect("/profile?access=review");
  if (response.status === 404) notFound();
  if (!response.ok) {
    const failure = await response.json().catch(() => null);
    const code = typeof failure?.code === "string" && /^[a-z_]{1,48}$/.test(failure.code)
      ? failure.code
      : "unknown";
    console.error("Finance API request failed", { status: response.status, code });
    throw new Error("The finance service is unavailable.");
  }
  return response.json();
}
