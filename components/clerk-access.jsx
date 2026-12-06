"use client";

import { SignIn, SignUp } from "@clerk/nextjs";

export function ClerkAccess({ register = false, destination = "/dashboard" }) {
  return register
    ? <SignUp routing="hash" signInUrl={"/sign-in?returnTo=" + encodeURIComponent(destination)} fallbackRedirectUrl={destination} />
    : <SignIn routing="hash" signUpUrl={"/sign-up?returnTo=" + encodeURIComponent(destination)} fallbackRedirectUrl={destination} />;
}
