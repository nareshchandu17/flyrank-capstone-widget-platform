import { Navbar } from "@/components/landing/Navbar";
import { Hero } from "@/components/landing/Hero";
import { FeatureShowcase } from "@/components/landing/FeatureShowcase";
import { ThemeSwitcherSection } from "@/components/landing/ThemeSwitcherSection";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { FAQ } from "@/components/landing/FAQ";
import { CTA } from "@/components/landing/CTA";
import { Footer } from "@/components/landing/Footer";

// Deliberately does NOT auto-redirect an authenticated visitor away —
// every CTA on this page (Navbar, Hero, final CTA) is auth-aware and points
// straight at /dashboard when logged in.
export function LandingPage() {
  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      <Navbar />
      <main>
        <Hero />
        <FeatureShowcase />
        <ThemeSwitcherSection />
        <HowItWorks />
        <FAQ />
        <CTA />
      </main>
      <Footer />
    </div>
  );
}
