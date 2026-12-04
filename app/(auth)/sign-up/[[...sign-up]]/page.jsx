import { ClerkAccess } from "@/components/clerk-access";
import { returnTo } from "@/lib/auth/return-to";

export default async function Page({ searchParams }) {
  const query = await searchParams;
  return <ClerkAccess register destination={returnTo(query.returnTo)} />;
}
