import Link from "next/link";
import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { legal } from "@/config/legal";
import { REPORT_REASONS, type ReportReason } from "@/lib/validation/report";
import { usernameSchema } from "@/lib/validation/username";
import { ContactForm } from "./contact-form";
import { siteHost } from "@/config/site";
import { humanCheckKey } from "@/server/turnstile";
import { getPublicProfile } from "@/server/profiles";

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
  // Which link it's about: only ones anyone can see on the page.
  const page = profile ? await getPublicProfile(profile) : null;
  const links = (page?.blocks ?? [])
    .filter((b) => b.title && b.type !== "header" && b.type !== "divider")
    .map((b) => ({ id: b.id, title: b.title }));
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
            . Our AI moderator looks at reports first. Our staff check its decisions, and only they
            can ban someone permanently.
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
              page instead. Our AI moderator answers most appeals, and staff can reopen its answer.
            </p>
          </>
        )
      }
    >
      <ContactForm
        siteKey={humanCheckKey()}
        profile={profile}
        links={links}
        initialLink={one(params.link)}
        initialReason={reason in REPORT_REASONS ? (reason as ReportReason) : ""}
        initialDetails={ref ? `Appeal of moderation decision ${ref}:\n\n` : ""}
      />
    </LegalPage>
  );
}
