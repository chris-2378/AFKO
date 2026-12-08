import type { Metadata } from "next";
import { AlertStatus } from "@/components/app/alert-status";
import { PageHeader } from "@/components/app/page-header";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { NewsExplorer } from "@/components/news/news-explorer";
import { getFindings, getPosts } from "@/lib/data/content";
import { getPublicAlert } from "@/lib/data/public";
import { QUARTERS } from "@/lib/map/quarters";

export const metadata: Metadata = {
  title: "News and rumour checks · AFKO",
  description: "Official news, rumour checks and each organisation's findings on recent events around Mount Cameroon.",
};

export default async function NewsPage() {
  const [alert, findings, posts] = await Promise.all([getPublicAlert(), getFindings(7, 8), getPosts(100)]);
  return (
    <>
      <Navbar />
      <main id="top">
        <PageHeader title="News and rumour checks" intro="Heard something? Check it here. Every answer shows which organisation gave it.">
          <AlertStatus alert={alert} />
        </PageHeader>
        <section className="bg-paper px-5 pb-20 pt-8 md:pt-10">
          <NewsExplorer posts={posts} findings={findings} quarters={QUARTERS.map((q) => ({ id: q.id, name: q.name }))} />
          <p className="mx-auto mt-10 max-w-[1080px] text-[0.82rem] text-slate">
            Includes data from the AFKO simulator during testing. AFKO does not predict eruptions; public alerts are issued only by an authorised organisation.
          </p>
        </section>
      </main>
      <Footer />
    </>
  );
}
