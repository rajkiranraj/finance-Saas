import { ClerkAccess } from "@/components/clerk-access";
import { returnTo } from "@/lib/auth/return-to";
import { Suspense } from "react";

export default async function Page({ searchParams }) {
  const query = await searchParams;
  return <Suspense fallback={<div className="auth-loading" aria-live="polite">Loading sign up…</div>}><ClerkAccess register destination={returnTo(query.returnTo)} /></Suspense>;
}
