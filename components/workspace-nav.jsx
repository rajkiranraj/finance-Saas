"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  ["/dashboard", "Overview"],
  ["/reports", "Reports"],
  ["/goals", "Savings goals"],
  ["/transaction/create", "Add transaction"],
  ["/profile", "Profile"],
  ["/billing", "Billing"],
  ["/settings", "Settings"],
];

export default function WorkspaceNav() {
  const pathname = usePathname();
  return (
    <nav className="workspace-nav" aria-label="Finance workspace">
      {links.map(([href, text]) => (
        <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>{text}</Link>
      ))}
    </nav>
  );
}
