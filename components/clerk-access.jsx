"use client";

import { SignIn, SignUp } from "@clerk/nextjs";
import { publishableKey } from "@/lib/auth/config";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

export function ClerkAccess({ register = false, destination = "/dashboard" }) {
  // This component is rendered through Clerk's client boundary. The secret key
  // is intentionally server-only, so only the browser-safe publishable key is
  // relevant when deciding whether to mount the widget.
  if (!publishableKey()) return (
    <Card className="max-w-md">
      <CardHeader><CardTitle>Sign-in is unavailable</CardTitle></CardHeader>
      <CardContent>This installation needs its Clerk configuration before you can sign in or create an account.</CardContent>
    </Card>
  );
  return register
    ? <SignUp routing="path" path="/sign-up" signInUrl={"/sign-in?returnTo=" + encodeURIComponent(destination)} fallbackRedirectUrl={destination} />
    : <SignIn routing="path" path="/sign-in" signUpUrl={"/sign-up?returnTo=" + encodeURIComponent(destination)} fallbackRedirectUrl={destination} />;
}
