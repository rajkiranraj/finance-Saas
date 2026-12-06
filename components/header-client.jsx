"use client";

import { ArrowUpRight, LayoutDashboard, Plus, Wallet } from "lucide-react";
import Link from "next/link";
import { UserButton, useAuth } from "@clerk/nextjs";

export default function HeaderClient() {
  const { isLoaded, isSignedIn } = useAuth();

  return (
    <header className="site-header" data-anim="nav">
      <nav className="site-nav" aria-label="Main navigation">
        <Link href="/" className="site-brand"><Wallet aria-hidden="true" size={18} /> WelthIQ</Link>
        {isLoaded && !isSignedIn && (
          <div className="site-nav-links">
            <Link href="/#features">Features</Link>
            <Link href="/#demo">Demo</Link>
            <Link href="/plans">Plans</Link>
          </div>
        )}
        <div className="site-nav-actions">
          {isLoaded && isSignedIn && (
            <>
            <Link href="/dashboard" className="site-nav-control" aria-label="Dashboard">
              <LayoutDashboard size={17} aria-hidden="true" /><span>Dashboard</span>
            </Link>
            <Link href="/transaction/create" className="site-nav-button" aria-label="Add transaction">
              <Plus size={17} aria-hidden="true" /><span>Add transaction</span>
            </Link>
            <UserButton userProfileMode="navigation" userProfileUrl="/profile" />
            </>
          )}
          {isLoaded && !isSignedIn && (
            <>
            <Link href="/sign-in">Sign in</Link>
            <Link href="/sign-up" className="site-nav-button">Sign up <ArrowUpRight size={15} aria-hidden="true" /></Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
