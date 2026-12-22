import type { Metadata } from "next";
import { MissingPage } from "@/components/missing-page";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <MissingPage prebuilt title="This page doesn't exist">
      <p>The link may be old, or there&apos;s a typo in the address.</p>
    </MissingPage>
  );
}
