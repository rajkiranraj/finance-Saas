"use client";
import { useAuth } from "@clerk/nextjs";
import { createContext, useContext, useEffect } from "react";

const TokenContext = createContext(async () => null);
export const useSessionToken = () => useContext(TokenContext);

export function ClerkSession({ children }) {
  const { getToken, isSignedIn } = useAuth();
  useEffect(() => {
    if (isSignedIn) sessionStorage.removeItem("welthiq-auth-redirect");
  }, [isSignedIn]);
  return <TokenContext.Provider value={getToken}>{children}</TokenContext.Provider>;
}
