import Link from "next/link";
import { Logo } from "@/components/logo";
import { Scene } from "@/components/scene";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <Scene />
      <header className="mx-auto w-full max-w-6xl px-5 py-5 sm:px-8">
        <Link href="/" aria-label="Refract home">
          <Logo />
        </Link>
      </header>
      <main className="flex flex-1 items-start justify-center px-5 pt-6 pb-16 sm:items-center sm:pt-0">
        {children}
      </main>
    </>
  );
}
