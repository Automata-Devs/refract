import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AuthCard } from "@/components/auth-card";
import { Logo } from "@/components/logo";
import { Scene } from "@/components/scene";
import { Alert } from "@/components/ui/alert";
import { limitReached, readLinkAccess } from "@/lib/validation/link-access";
import { idSchema } from "@/lib/validation/profile";
import { getLinkTarget } from "@/server/profiles";
import { humanCheckKey } from "@/server/turnstile";
import { UnlockForm } from "./unlock-form";

export const metadata: Metadata = {
  title: "Open link",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** The stop between a visitor and a locked or used-up link. Never shows the destination. */
export default async function OpenLinkPage({ params }: PageProps<"/go/[id]/open">) {
  const id = idSchema.safeParse((await params).id);
  const target = id.success ? await getLinkTarget(id.data) : null;
  if (!target?.url || target.safety === "flagged") notFound();
  const access = readLinkAccess(target.type === "link" ? target.data : null);
  const title = target.title?.trim() || "This link";
  const back = (
    <Link href={`/${target.slug}`} className="hover:text-ink-100">
      Back to @{target.slug}
    </Link>
  );

  let body;
  if (limitReached(access)) {
    body = (
      <Alert tone="info">This link has reached its click limit and is no longer available.</Alert>
    );
  } else if (access.lock === "none") {
    // Nothing to unlock (the settings changed since the visitor got here): go straight through.
    body = (
      <Link href={`/go/${id.data}`} className="text-(--accent) underline underline-offset-4">
        Continue to the link
      </Link>
    );
  } else {
    body = <UnlockForm id={id.data!} lock={access.lock} siteKey={humanCheckKey()} />;
  }

  return (
    <>
      <Scene />
      <header className="mx-auto w-full max-w-6xl px-5 py-5 sm:px-8">
        <Link href="/" aria-label="Refract home">
          <Logo />
        </Link>
      </header>
      <main className="flex flex-1 items-start justify-center px-5 pt-6 pb-16 sm:items-center sm:pt-0">
        <AuthCard
          title={
            limitReached(access)
              ? "Link unavailable"
              : access.lock === "age"
                ? "18+ link"
                : "Locked link"
          }
          subtitle={
            <>
              <span className="font-medium text-ink-100">{title}</span>
              {access.lock === "password" && !limitReached(access)
                ? " is protected with a password."
                : access.lock === "age" && !limitReached(access)
                  ? " may contain content for adults only."
                  : null}
            </>
          }
          footer={back}
        >
          {body}
        </AuthCard>
      </main>
    </>
  );
}
