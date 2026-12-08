import { About } from "@/components/about";
import { Contact } from "@/components/contact";
import { Footer } from "@/components/footer";
import { Hero } from "@/components/hero/hero";
import { Navbar } from "@/components/navbar";
import { Partners } from "@/components/partners";
import { ScrollReveal } from "@/components/scroll-reveal";

export default function Home() {
  return (
    <>
      <Navbar />
      <main>
        <Hero />
        <About />
        <Partners />
        <Contact />
      </main>
      <Footer />
      <ScrollReveal />
    </>
  );
}
