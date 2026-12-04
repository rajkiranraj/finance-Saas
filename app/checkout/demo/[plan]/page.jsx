import { notFound } from "next/navigation";
import { PLANS } from "@/data/plans";
import DemoCheckout from "./checkout";

export const metadata = { title: "Demo checkout · WelthIQ" };

export default async function CheckoutPage({ params, searchParams }) {
  const { plan: id } = await params;
  if (id === "custom") {
    const { amount } = await searchParams;
    const initial = typeof amount === "string" && /^\d{1,12}(?:\.\d{1,2})?$/.test(amount) ? amount : "";
    return <DemoCheckout key={"custom-" + initial} initialAmount={initial} />;
  }
  const plan = PLANS.find(option => option.id === id);
  if (!plan) notFound();
  return <DemoCheckout key={id} plan={plan} />;
}
