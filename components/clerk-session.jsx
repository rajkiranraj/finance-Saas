"use client";
import { useAuth } from "@clerk/nextjs";
import { createContext, useContext } from "react";

const TokenContext = createContext(async () => null);
export const useSessionToken = () => useContext(TokenContext);

export function ClerkSession({ children }) {
  const { getToken } = useAuth();
  return <TokenContext.Provider value={getToken}>{children}</TokenContext.Provider>;
}
