import { ArrowUpRight, Play } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import DemoVideo from "@/components/demo-video";

export default function HeroSection() {
  return (
    <section className="landing-hero" aria-labelledby="home-title" data-enter>
      <div className="landing-hero-copy">
        <a className="hero-badge" data-anim="hero-badge" href="#features">Explore WelthIQ <ArrowUpRight size={14} aria-hidden="true" /></a>
        <h1 id="home-title">
          <span className="line-mask"><span data-anim="hero-line">Personal finance.</span></span>
          <span className="line-mask"><span data-anim="hero-line">One clear view.</span></span>
        </h1>
        <p data-anim="hero-subtitle">Track spending, set budgets and understand where your money goes. See every account in one place, with amounts in Indian rupees (INR).</p>
        <div className="landing-hero-actions" data-anim="hero-actions">
          <Button asChild size="lg" className="hero-primary">
            <Link href="/dashboard">Get started <ArrowUpRight aria-hidden="true" /></Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="hero-secondary">
            <a href="#demo"><Play aria-hidden="true" /> Watch demo</a>
          </Button>
        </div>
      </div>
      <div className="showcase-links" data-anim="showcase-links" aria-label="Explore the product">
        <a href="#demo">Walkthrough</a><a href="#features">Features</a><a href="#workflow">Setup</a>
      </div>
      <div id="demo" className="showcase-perspective">
        <div data-anim="showcase-entry">
          <div className="landing-demo" data-anim="showcase-frame">
            <DemoVideo />
          </div>
        </div>
      </div>
    </section>
  );
}
