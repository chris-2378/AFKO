import { ROUTES } from "@/lib/constants";
import { ContactForm } from "./contact-form";

export function Contact() {
  return (
    <section id="contact" aria-labelledby="contact-heading" className="bg-paper px-5 pb-20 pt-4 md:pb-24">
      <div className="mx-auto grid max-w-[1080px] grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_1.25fr] lg:items-center lg:gap-16">
        <div data-reveal="left">
          <h2 id="contact-heading" className="section-title">
            Special cases?
            <br />
            Email us.
          </h2>
          <p className="mt-4 max-w-md leading-relaxed text-slate">
            For urgent or unusual situations that do not fit the report form, send us a message.
          </p>
          <p className="mt-6 max-w-md border-l-2 border-indigo pl-4 text-[0.95rem] leading-relaxed text-slate">
            <strong className="text-charcoal">In danger right now?</strong> Do not wait for an email. Follow
            guidance from civil protection and use the{" "}
            <a href={ROUTES.reportCase} className="font-semibold text-indigo underline underline-offset-2">
              report form
            </a>
            .
          </p>
        </div>
        <div data-reveal="right">
          <ContactForm />
        </div>
      </div>
    </section>
  );
}
