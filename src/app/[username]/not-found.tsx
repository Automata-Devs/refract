import Link from "next/link";
import { MissingPage } from "@/components/missing-page";
import { buttonClass } from "@/components/ui/button";
import { inClosedBeta } from "@/config/early-access";
import { MissingAddress } from "./missing-address";

/** The same for an unused, private, hidden and deleted address, so it never says which one it is. */
export default function NoSuchProfile() {
  return (
    <MissingPage
      title={<MissingAddress />}
      action={
        <Link href="/signup" className={buttonClass()}>
          {inClosedBeta() ? "Join the waitlist" : "Get your own page"}
        </Link>
      }
    >
      <p>
        Check the address for a typo. If it&apos;s right, the person behind it may have moved, or
        they haven&apos;t made their page public.
      </p>
    </MissingPage>
  );
}
