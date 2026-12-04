"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, CreditCard, LoaderCircle, Wallet } from "lucide-react";
import { formatCurrencyINR } from "@/lib/utils";
import styles from "./checkout.module.css";

export default function DemoCheckout({ plan = null, initialAmount = "" }) {
  const [digits, setDigits] = useState("4242");
  const [customAmount, setCustomAmount] = useState(initialAmount);
  const [stage, setStage] = useState("entry");
  const receipt = useRef(null);
  const value = plan?.priceInr ?? Number(customAmount);
  const validAmount = Boolean(plan) || (/^\d{1,12}(?:\.\d{1,2})?$/.test(customAmount) && value > 0);
  const amount = validAmount ? formatCurrencyINR(value, { minimumFractionDigits: Number.isInteger(value) ? 0 : 2 }) : "—";

  useEffect(() => {
    if (stage === "complete") receipt.current?.focus({ preventScroll: true });
    if (stage !== "processing") return;
    const timer = setTimeout(() => setStage("complete"), 650);
    return () => clearTimeout(timer);
  }, [stage]);

  function submit(event) {
    event.preventDefault();
    if (stage === "entry" && validAmount) setStage("processing");
  }

  return (
    <div className={styles.page}>
      <Link className={styles.back} href="/plans"><ArrowLeft size={16} /> Plans</Link>
      <div className={styles.sheet}>
        <section className={styles.summary} aria-label="Order summary">
          <div className={styles.brand}><Wallet size={21} /> WelthIQ</div>
          <div className={styles.summaryBody}>
            <p>{plan ? plan.name + " plan" : "Custom payment"}</p>
            <strong>{amount}</strong>
            <span>One-time payment</span>
          </div>
          <div className={styles.contours} aria-hidden="true" />
          <div className={styles.summaryFoot}><span>Order total</span><b>{amount} INR</b></div>
        </section>
        <section className={styles.panel} aria-label="Payment">
          {stage === "complete" ? (
            <div className={styles.result}>
              <div className={styles.tick}><Check size={28} strokeWidth={2.5} /></div>
              <h1 tabIndex={-1} ref={receipt}>Payment successful</h1>
              <p>Your simulated {amount} payment{plan ? " for WelthIQ " + plan.name : ""} is complete. No money was charged.</p>
              <Link className={styles.action} href="/plans">Back to plans <ArrowRight size={18} /></Link>
            </div>
          ) : (
            <form onSubmit={submit} autoComplete="off">
              <h1>Payment details</h1>
              <p>Try checkout with a demo card. No money will be charged.</p>
              {!plan && <>
                <label className={styles.label} htmlFor="custom-amount">Amount in INR</label>
                <div className={styles.field}>
                  <span aria-hidden="true">₹</span>
                  <input id="custom-amount" inputMode="decimal" placeholder="0.00" maxLength={15}
                    value={customAmount} disabled={stage === "processing"} aria-describedby="amount-hint"
                    onChange={event => setCustomAmount(event.target.value)} />
                </div>
                <small id="amount-hint">Enter a positive amount with up to two decimal places.</small>
              </>}
              <label className={styles.label} htmlFor="demo-digits">Test card number</label>
              <div className={styles.field}>
                <CreditCard size={22} aria-hidden="true" />
                <span aria-hidden="true">•••• &nbsp; •••• &nbsp; ••••</span>
                <input id="demo-digits" aria-describedby="demo-hint" inputMode="numeric" autoComplete="off"
                  value={digits} placeholder="4242" maxLength={4} disabled={stage === "processing"}
                  onChange={event => setDigits(event.target.value.replace(/\D/g, ""))} />
              </div>
              <small id="demo-hint">Use any four test digits for the ending.</small>
              <button className={styles.action} disabled={stage === "processing" || !validAmount}>
                {stage === "processing" ? <><LoaderCircle className={styles.spinner} size={18} /> Processing…</> : <>Pay {validAmount && amount} <ArrowRight size={18} /></>}
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
