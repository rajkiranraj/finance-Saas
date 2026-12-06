"use client";

import { SignIn, SignUp } from "@clerk/nextjs";

export function ClerkAccess({ register = false, destination = "/dashboard" }) {
  return register
    ? <SignUp routing="path" path="/sign-up" signInUrl={"/sign-in?returnTo=" + encodeURIComponent(destination)} fallbackRedirectUrl={destination} />
    : <SignIn routing="path" path="/sign-in" signUpUrl={"/sign-up?returnTo=" + encodeURIComponent(destination)} fallbackRedirectUrl={destination} />;
}
