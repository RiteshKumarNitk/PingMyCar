import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { SkipLink } from "@/components/shared/SkipLink";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SkipLink />
      <Navbar />
      <main id="main" tabIndex={-1} className="focus:outline-none">{children}</main>
      <Footer />
    </>
  );
}
