import Link from "next/link";
import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { legal } from "@/config/legal";
import { REPORT_REASONS, type ReportReason } from "@/lib/validation/report";
import { usernameSchema } from "@/lib/validation/username";
import { ContactForm } from "./contact-form";
import { siteHost } from "@/config/site";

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
            You&apos;re reporting{" "}
            <strong className="text-ink-100">
              {siteHost}/{profile}
            </strong>
            {one(params.link) ? " and the link you clicked from" : ""}. Reports are reviewed by a
            person.
          </p>
        ) : (
          <>
            <p>
              Report content, ask a question or exercise your privacy rights.
              {legal.contactEmail ? ` You can also email ${legal.contactEmail}.` : ""}
            </p>
            <p className="mt-3 text-base">
              Want to appeal a warning or ban on your account? Use the separate appeal form on your{" "}
              <Link href="/moderation" className="underline underline-offset-2">
                account status
              </Link>{" "}
              page instead. It goes straight to a different member of staff.
            </p>
          </>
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
