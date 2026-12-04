import Link from "next/link";
import { Button } from "@/components/ui/button";

const transactions = [
  ["Groceries", 840],
  ["Train fare", 120],
  ["Coffee", 180],
];
const spendingDays = [
  ["Mon", 32], ["Tue", 48], ["Wed", 29], ["Thu", 57],
  ["Fri", 43], ["Sat", 92], ["Sun", 36],
];

export function LandingPreviews() {
  const cards = [
    {
      title: "Record spending",
      interactive: true,
      description: "Put everyday purchases in one place with an amount and category.",
      visual: (
        <div className="preview-surface">
          <strong>Recent transactions</strong>
          {transactions.map(([label, amount]) => (
            <div className="preview-row" data-anim="receipt-row" key={label}>
              <span>{label}</span>
              <Link className="underline underline-offset-4" href={`/checkout/demo/custom?amount=${amount}`}
                aria-label={`Try checkout for ${label}, ₹${amount}`}>₹{amount}</Link>
            </div>
          ))}
          <div className="preview-count" aria-hidden="true">
            {transactions.map(([label], index) =>
              <span data-anim="receipt-count" key={label}>{index + 1} recorded</span>
            )}
          </div>
        </div>
      ),
    },
    {
      title: "Organize your ledger",
      description: "Give transactions meaningful categories so monthly reports are easier to read.",
      visual: (
        <div className="preview-surface preview-dark">
          <strong>Before and after categorizing</strong>
          {["Rent", "Groceries", "Train fare", "Coffee", "Internet"].map((label, index) => (
            <div className="preview-row" data-anim="review-row" key={label}>
              <span className="preview-review-label">{label}<i data-anim="review-strike" /></span>
              <span className="preview-status">
                <span data-anim="review-old">Uncategorized</span>
                <span data-anim="review-new">{["Housing", "Groceries", "Transport", "Dining", "Utilities"][index]}</span>
              </span>
            </div>
          ))}
          <div className="preview-summary"><span data-anim="review-summary-old">5 to categorize</span><span data-anim="review-summary-new">5 categorized</span></div>
        </div>
      ),
    },
    {
      title: "Spot spending patterns",
      interactive: true,
      description: "See when spending changes and which expenses contributed to the difference.",
      visual: (
        <div className="preview-surface preview-chart">
          <strong>Spending this week</strong>
          <div className="preview-chart-body">
            <span className="preview-average" data-anim="chart-average" />
            {spendingDays.map(([day, height]) => (
              <div className="preview-column" key={day}>
                <span className={day === "Sat" ? "preview-peak" : ""} style={{ height: height + "%" }} data-anim="chart-bar" />
                <span>{day}</span>
              </div>
            ))}
            <Link className="preview-tooltip underline underline-offset-2" data-anim="chart-tooltip"
              href="/checkout/demo/custom?amount=920" aria-label="Try checkout for ₹920">Sat · ₹920</Link>
          </div>
        </div>
      ),
    },
    {
      title: "Check balances on your phone",
      description: "Open WelthIQ in your mobile browser to see accounts and recent activity.",
      visual: (
        <div className="preview-surface preview-dark preview-phone-wrap">
          <div className="preview-phone" data-anim="phone">
            <strong>Your accounts</strong>
            {["Everyday account", "Savings", "Credit card"].map((name) =>
              <div className="preview-row" data-anim="phone-row" key={name}>{name}</div>
            )}
          </div>
        </div>
      ),
    },
  ];

  return (
    <section className="site-wrap landing-section" aria-labelledby="preview-title">
      <div className="landing-section-intro">
        <h2 id="preview-title">The finance workspace.</h2>
        <p>See how WelthIQ organizes accounts, transactions and spending. The previews use sample data.</p>
      </div>
      <div className="landing-preview-list">
          {cards.map(({ title, description, visual, interactive }) => (
          <article className="landing-preview" data-anim="feature-card" key={title}>
            <div><h3>{title}</h3><p>{description}</p></div>
            <div data-anim="feature-visual" aria-hidden={interactive ? undefined : true}>{visual}</div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function LandingWorkspace() {
  return (
    <section className="site-wrap landing-section" aria-labelledby="workspace-title">
      <div className="workspace-preview" data-anim="workspace">
        <div>
          <h2 id="workspace-title">Your next monthly review.</h2>
          <p>Open the dashboard to review spending, compare it with your budget, and find your monthly reports.</p>
          <Button asChild className="mt-6"><Link href="/dashboard">Open dashboard</Link></Button>
        </div>
        <div className="workspace-simulation" aria-hidden="true">
          <strong>Monthly review · sample</strong>
          <div className="preview-row" data-anim="workspace-step">Accounts organized</div>
          <div className="preview-row" data-anim="workspace-step">Spending checked against budget</div>
          <div className="preview-row" data-anim="workspace-step">Monthly report ready</div>
          <div className="workspace-swatches">
            <span data-anim="workspace-swatch">Accounts</span>
            <span data-anim="workspace-swatch">Budget</span>
            <span data-anim="workspace-swatch">Report</span>
          </div>
        </div>
      </div>
    </section>
  );
}
