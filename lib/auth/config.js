// Read at runtime so the same image can serve different Clerk instances.
export function publishableKey() {
  const env = process.env;
  return env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || env.CLERK_PUBLISHABLE_KEY;
}

export function clerkConfigured() {
  return Boolean(publishableKey() && process.env.CLERK_SECRET_KEY);
}
