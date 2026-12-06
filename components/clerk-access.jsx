"use client";

import { SignIn, SignUp } from "@clerk/nextjs";
import { clerkConfigured } from "@/lib/auth/config";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

export function ClerkAccess({ register = false, destination = "/dashboard" }) {
  if (!clerkConfigured()) return (
    <Card className="max-w-md">
      <CardHeader><CardTitle>Sign-in is unavailable</CardTitle></CardHeader>
      <CardContent>This installation needs its Clerk configuration before you can sign in or create an account.</CardContent>
    </Card>
  );
  return register
    ? <SignUp routing="path" path="/sign-up" signInUrl={"/sign-in?returnTo=" + encodeURIComponent(destination)} fallbackRedirectUrl={destination} />
    : <SignIn routing="path" path="/sign-in" signUpUrl={"/sign-up?returnTo=" + encodeURIComponent(destination)} fallbackRedirectUrl={destination} />;
}
