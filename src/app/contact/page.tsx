import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { legal } from "@/config/legal";
import { REPORT_REASONS, type ReportReason } from "@/lib/validation/report";
import { usernameSchema } from "@/lib/validation/username";
import { ContactForm } from "./contact-form";

export const metadata: Metadata = {
  title: "Contact and report",
  description: "Report a Refract page or get in touch.",
  alternates: { canonical: "/contact" },
};

export default async function ContactPage({ searchParams }: PageProps<"/contact">) {
  const params = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
  const slug = usernameSchema.safeParse(one(params.profile));
  const profile = slug.success ? slug.data : "";
  const reason = one(params.reason);
  const ref = /^[0-9A-F]{8}$/.test(one(params.ref)) ? one(params.ref) : "";
  return (
    <LegalPage
      dated={false}
      title={profile ? "Report a page" : "Contact us"}
      intro={
        profile ? (
          <p>
            You&apos;re reporting <strong className="text-ink-100">refract.to/{profile}</strong>
            {one(params.link) ? " and the link you clicked from" : ""}. Reports are reviewed by a
            person.
          </p>
        ) : (
          <p>
            Report content, ask a question, exercise your privacy rights or appeal a moderation
            decision.
            {legal.contactEmail ? ` You can also email ${legal.contactEmail}.` : ""}
          </p>
        )
      }
    >
      <ContactForm
        profile={profile}
        link={one(params.link)}
        initialReason={reason in REPORT_REASONS ? (reason as ReportReason) : ""}
        initialDetails={ref ? `Appeal of moderation decision ${ref}:\n\n` : ""}
      />
    </LegalPage>
  );
}
