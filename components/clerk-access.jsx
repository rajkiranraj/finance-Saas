"use client";

import dynamic from "next/dynamic";

const SignIn = dynamic(() => import("@clerk/nextjs").then((mod) => mod.SignIn), {
  ssr: false,
  loading: () => <div className="auth-loading" aria-live="polite">Loading sign in…</div>,
});
const SignUp = dynamic(() => import("@clerk/nextjs").then((mod) => mod.SignUp), {
  ssr: false,
  loading: () => <div className="auth-loading" aria-live="polite">Loading sign up…</div>,
});

export function ClerkAccess({ register = false, destination = "/dashboard" }) {
  return <>
    <span data-auth-mount-marker style={{ display: "block", position: "absolute", width: 1, height: 1, overflow: "hidden" }}>auth-mount</span>
    {register
      ? <SignUp routing="hash" signInUrl={"/sign-in?returnTo=" + encodeURIComponent(destination)} fallbackRedirectUrl={destination} />
      : <SignIn routing="hash" signUpUrl={"/sign-up?returnTo=" + encodeURIComponent(destination)} fallbackRedirectUrl={destination} />}
  </>;
}
