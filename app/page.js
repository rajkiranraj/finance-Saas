import { ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { featuresData, testimonialsData } from "@/data/landing";
import HeroSection from "@/components/hero";
import LandingMotion from "@/components/landing-motion";
import { LandingPreviews, LandingWorkspace } from "@/components/landing-previews";
import styles from "./plans-cta.module.css";

export const metadata = {
  other: { "page-type": "software", "site-kind": "software" },
};

export default function LandingPage() {
  return (
    <>
      <LandingMotion />
      <HeroSection />

      <section id="features" data-light-canvas className="site-wrap wrap landing-section" aria-labelledby="features-title">
        <div className="landing-section-intro" data-anim="section-intro">
          <h2 id="features-title">Accounts, budgets and reports.</h2>
          <p>Bring transactions, budgets and reports together so you can see what changed and where to look next.</p>
        </div>
        <div className="feature-grid" data-anim="bento">
          {featuresData.map(({ icon, title, description }) => (
            <article className="feature-panel" data-anim="bento-cell" key={title}>
              <div className="feature-icon" aria-hidden="true">{icon}</div>
              <div>
                <h3>{title}</h3>
                <p>{description}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <LandingPreviews />

      <section id="workflow" className="landing-workflow" aria-labelledby="workflow-title">
        <div className="site-wrap wrap landing-section">
          <div className="landing-section-intro" data-anim="workflow-intro">
            <h2 id="workflow-title">How WelthIQ works.</h2>
            <p>Start with one account. Add the details that matter as you go.</p>
          </div>
          <div className="workflow-compare" data-anim="comparison">
            <strong data-anim="comparison-start">Review a month of spending</strong>
            <svg viewBox="0 0 240 44" preserveAspectRatio="none" aria-hidden="true">
              <path d="M120 0 V18 H40 V44 M120 18 H200 V44" data-anim="comparison-branch" />
            </svg>
            <div>
              <p data-anim="comparison-card"><strong>Individual entries</strong><br />Purchases and income as they happen.</p>
              <p data-anim="comparison-card"><strong>Monthly report</strong><br />Totals and expenses grouped by category.</p>
            </div>
          </div>
          <ol className="workflow-list" data-anim="workflow-steps">
            <li><h3>Add an account</h3><p>Create an account for your everyday spending, savings or credit card.</p></li>
            <li><h3>Record spending</h3><p>Enter purchases and income, categorize them and set a monthly budget.</p></li>
            <li><h3>Review the month</h3><p>See spending by category and open your monthly reports from the dashboard.</p></li>
          </ol>
        </div>
      </section>

      <LandingWorkspace />
      <section className="site-wrap landing-section" aria-labelledby="faq-title">
        <div className="landing-section-intro"><h2 id="faq-title">Frequently asked questions.</h2></div>
        <div className="landing-faq">
          <details data-faq-item><summary>Which currency does WelthIQ use?</summary><p>WelthIQ displays amounts in Indian rupees (INR).</p></details>
          <details data-faq-item><summary>Can I track multiple accounts?</summary><p>Yes. Create separate accounts for spending, savings and other balances.</p></details>
          <details data-faq-item><summary>Where are monthly reports?</summary><p>Sign in and choose Reports from the finance workspace.</p></details>
        </div>
      </section>

      <section id="testimonials" className="site-wrap wrap landing-section" aria-labelledby="voices-title">
        <div className="landing-section-intro"><h2 id="voices-title">User stories.</h2></div>
        <div className="quote-grid">
          {testimonialsData.map(({ name, role, image, quote }) => (
            <figure className="quote-panel" data-anim="quote" key={name}>
              <blockquote>“{quote}”</blockquote>
              <figcaption>
                <Image src={image} alt="" width={40} height={40} />
                <div><strong>{name}</strong><span>{role}</span></div>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section id="view-plans" className={styles.scene} data-anim="finale" aria-labelledby="plans-heading">
        <div className={styles.flare} data-anim="finale-flare" aria-hidden="true" />
        <div className={styles.dome} data-anim="finale-dome" aria-hidden="true" />
        <div className={styles.curtain} data-anim="finale-curtain" aria-hidden="true" />
        <div className={styles.backstop} data-anim="finale-backstop" aria-hidden="true" />
        <div className={styles.content}>
          <h2 className={styles.headline} id="plans-heading">
            <span data-anim="finale-top">Your money, in view.</span>
            <span data-anim="finale-bottom">Take control of your finances.</span>
          </h2>
          <Button asChild size="lg" className={styles.action}>
            <Link href="/plans">View Plans <ArrowUpRight aria-hidden="true" /></Link>
          </Button>
        </div>
      </section>
    </>
  );
}
