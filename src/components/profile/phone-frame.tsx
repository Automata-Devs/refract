import { cn } from "@/lib/cn";
import { themeVars } from "@/lib/themes";
import { ProfileBackground } from "./profile-background";
import { bleedsToEdge, ProfileView, type ProfileViewData } from "./profile-view";

const W = 360;
const H = 720;

/**
 * A profile drawn at phone size and scaled down: a picture of the product made from the real
 * components. Decorative, so it's hidden from assistive technology and can't be focused.
 */
export function PhoneFrame({
  data,
  scale = 0.75,
  className,
}: {
  data: ProfileViewData;
  scale?: number;
  className?: string;
}) {
  return (
    <div
      aria-hidden
      inert
      className={cn(
        "relative shrink-0 overflow-hidden rounded-[2rem] border border-white/10 shadow-[0_40px_80px_-30px_rgb(0_0_0/0.9)] ring-4 ring-ink-950/80",
        className,
      )}
      style={{ width: W * scale, height: H * scale }}
    >
      <div
        className="relative isolate origin-top-left overflow-hidden"
        style={{ ...themeVars(data.theme), width: W, height: H, transform: `scale(${scale})` }}
      >
        <ProfileBackground theme={data.theme} contained />
        <div className={cn("pb-6", !bleedsToEdge(data.theme) && "px-3 pt-10")}>
          <ProfileView preview data={data} />
        </div>
        <span className="absolute top-3 left-1/2 h-1.5 w-16 -translate-x-1/2 rounded-full bg-black/50" />
      </div>
    </div>
  );
}
