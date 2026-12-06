import "lenis/dist/lenis.css";
import "./globals.css";
import "react-loading-skeleton/dist/skeleton.css";
import { ClerkProvider } from "@clerk/nextjs";
import { ClerkSession } from "@/components/clerk-session";
import { clerkConfigured, publishableKey } from "@/lib/auth/config";
import Header from "@/components/header";
import SmoothScrollProvider from "@/components/smooth-scroll-provider";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { SessionHistory } from "@/components/session-history";
import { Toaster } from "sonner";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "WelthIQ",
  description: "One stop Finance Platform",
};

export default function RootLayout({ children }) {
  const content = <>
        <SmoothScrollProvider />
        <SessionHistory />
        <a className="site-skip" href="#main-content">Skip to content</a>
        <Header />
        <main id="main-content" tabIndex={-1} className="min-h-screen">{children}</main>
        <Toaster richColors />

        <footer className="site-footer">
          <div className="footer-inner">
            <div className="site-footer-links" data-anim="footer-links">
              <div className="footer-intro">
                <h2>Get started with WelthIQ</h2>
                <p>See your spending, budgets and accounts in one place.</p>
                <Link className="footer-action" href="/dashboard" prefetch={false}>Open WelthIQ <ArrowUpRight size={16} aria-hidden="true" /></Link>
              </div>
              <nav className="footer-column" aria-label="Explore WelthIQ">
                <h3>Explore</h3>
                <Link href="/#features">Features</Link>
                <Link href="/#demo">Walkthrough</Link>
                <Link href="/plans">Plans</Link>
              </nav>
              <nav className="footer-column" aria-label="Your workspace">
                <h3>Workspace</h3>
                <Link href="/dashboard" prefetch={false}>Dashboard</Link>
                <Link href="/reports" prefetch={false}>Reports</Link>
                <Link href="/profile" prefetch={false}>Profile</Link>
              </nav>
            </div>
            <p className="footer-credit">Developed and maintained by Rajkiran</p>
          </div>
          <div className="footer-monument">
            <div data-anim="footer-glow" aria-hidden="true" />
            <Link className="footer-wordmark" data-anim="footer-mark" href="/" aria-label="WelthIQ home">WelthIQ</Link>
          </div>
        </footer>
  </>;
  return (
    <html lang="en" data-type="software">
      <head>
        <link rel="icon" href="/logo.png" sizes="any" />
      </head>
      <body>
        {clerkConfigured() ? (
          <ClerkProvider dynamic publishableKey={publishableKey()} proxyUrl={process.env.NEXT_PUBLIC_CLERK_PROXY_URL || "/__clerk"} appearance={{ variables: { colorPrimary: "#a4350d", colorBackground: "#fff9f2", colorText: "#1a0e08", colorInputBackground: "#fffdf9", borderRadius: "0.75rem", fontFamily: "var(--font-site)" } }}
            signInUrl="/sign-in" signUpUrl="/sign-up" afterSignOutUrl="/">
            <ClerkSession>{content}</ClerkSession>
          </ClerkProvider>
        ) : content}
      </body>
    </html>
  );
}
