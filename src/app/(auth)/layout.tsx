import { Scene } from "@/components/scene";
import { SiteHeader } from "@/components/site/site-header";
import { MiniFooter } from "@/components/site/mini-footer";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <Scene />
      <SiteHeader />
      <main className="flex flex-1 items-start justify-center px-5 pt-12 pb-16 sm:items-center sm:pt-0">
        {children}
      </main>
      <MiniFooter />
    </>
  );
}
