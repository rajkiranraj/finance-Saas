import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { signInFor } from "@/lib/auth/return-to";
import { clerkConfigured, publishableKey } from "@/lib/auth/config";

const protectedPage = /^\/(dashboard|reports|profile|account|transaction|billing|onboarding|goals|settings)(?:\/|$)/;

function redirectToSignIn(request) {
  const location = signInFor(request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(new URL(location, request.url));
}

const authenticate = clerkMiddleware(async (auth, request) => {
  if (protectedPage.test(request.nextUrl.pathname) && !(await auth()).userId) {
    return redirectToSignIn(request);
  }
}, () => ({
  publishableKey: publishableKey(),
  // The production *.vercel.app host uses Clerk's app-origin proxy. Keep the
  // route explicit because providing NEXT_PUBLIC_CLERK_PROXY_URL disables the
  // SDK's implicit auto-proxy detection.
  frontendApiProxy: { enabled: true, path: "/__clerk" },
  authorizedParties: (process.env.DJANGO_CSRF_TRUSTED_ORIGINS || "").split(",").filter(Boolean),
  signInUrl: "/sign-in",
  signUpUrl: "/sign-up",
}));

export default async function middleware(request, event) {
  // Explicitly keep keyless provisioning out of unconfigured installations.
  if (!clerkConfigured()) {
    return protectedPage.test(request.nextUrl.pathname)
      ? redirectToSignIn(request)
      : NextResponse.next();
  }
  const response = await authenticate(request, event);
  // Clerk attaches its verified request headers to a same-URL rewrite. Continue
  // locally so Next cannot proxy back to itself when it normalizes a loopback host.
  const rewrite = response?.headers.get("x-middleware-rewrite");
  if (rewrite === request.url || rewrite === request.nextUrl.href) {
    response.headers.delete("x-middleware-rewrite");
    response.headers.set("x-middleware-next", "1");
  }
  return response;
}

export const config = {
  matcher: [
    "/__clerk/:path*",
    "/((?!api/v1/|_next/|[^?]*\\.(?:html?|css|js|jpe?g|png|webp|gif|svg|ico|woff2?|mp4|txt|xml)).*)",
  ],
};
