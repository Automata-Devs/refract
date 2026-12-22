import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { themeVars } from "@/lib/themes";
import type { Theme } from "@/lib/validation/theme";
import {
  CoverHeader,
  CoverPicture,
  Header,
  IndexHeader,
  InlineHeader,
  metaItems,
  MetaLine,
  PosterHeader,
} from "./profile-header";
import { Blocks } from "./profile-links";
import type { ProfileViewData } from "./types";

export type { ProfileViewBlock, ProfileViewData } from "./types";

/** Whether the page's picture runs to the screen's edges on phones, so the frame adds no space. */
export const bleedsToEdge = (theme: Theme) => theme.style.layout === "cover";

const WIDTH: Record<Theme["style"]["layout"], string> = {
  card: "max-w-[32rem]",
  inline: "max-w-[28rem]",
  bento: "max-w-[62rem]",
  split: "max-w-[56rem]",
  full: "max-w-[38rem]",
  minimal: "max-w-[32rem]",
  poster: "max-w-[44rem]",
  cover: "max-w-[60rem]",
  index: "max-w-[48rem]",
};

/** The card's material. A flat card at zero opacity is no card at all. */
function surface({ mode, style }: Theme) {
  if (style.surface === "flat") {
    return style.cardOpacity === 0
      ? { className: "", bare: true }
      : {
          className: "rounded-(--radius-pane) border border-(--p-border) bg-(--p-surface)",
          bare: false,
        };
  }
  if (style.surface === "frame") {
    return {
      className:
        "rounded-(--radius-pane) border-[2.5px] border-(--p-text) bg-(--p-surface) shadow-[7px_7px_0_0_var(--p-text)]",
      bare: false,
    };
  }
  return {
    className: cn("glass rounded-(--radius-pane)", mode === "dark" && "glass-prism"),
    bare: false,
  };
}

/** Rendered identically on the public page and in the dashboard's live preview. */
export function ProfileView({
  data,
  preview = false,
  animate = !preview,
  className,
}: {
  data: ProfileViewData;
  preview?: boolean;
  /** Plays the page's entrance. Off in previews, except to show one that was just picked. */
  animate?: boolean;
  className?: string;
}) {
  const { theme } = data;
  const { layout, entrance } = theme.style;
  const moves = theme.motion && animate;
  return (
    <div
      style={themeVars(theme)}
      data-layout={layout}
      data-enter={moves && entrance !== "rise" ? entrance : undefined}
      className={cn(
        "@container mx-auto w-full font-(family-name:--p-font) text-(--p-text)",
        WIDTH[layout],
        moves && entrance === "rise" && "animate-rise",
        !theme.motion && "p-still",
        className,
      )}
    >
      <Layout data={data} preview={preview} />
    </div>
  );
}

function Layout({ data, preview }: { data: ProfileViewData; preview: boolean }): ReactNode {
  const { theme } = data;
  const { layout } = theme.style;
  const { className: pane, bare } = surface(theme);
  const props = { data, preview };

  switch (layout) {
    case "bento":
      return (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 @3xl:grid-cols-[20rem_minmax(0,1fr)] @3xl:items-start @3xl:gap-4">
          <div
            data-profile-card={bare ? undefined : ""}
            data-in=""
            className={cn(
              pane,
              bare ? "px-1 pt-2 pb-4 @3xl:pr-6" : "px-5 pt-7 pb-5",
              "@3xl:sticky @3xl:top-8",
            )}
          >
            <Header {...props} bleed={bare ? undefined : "-mx-5 -mt-7 w-[calc(100%+2.5rem)]"} />
          </div>
          <Blocks {...props} />
        </div>
      );

    case "inline": {
      const where = metaItems(data, "where");
      return (
        <div data-profile-card={bare ? undefined : ""} className={cn(pane, "p-5")}>
          <div data-in="">
            <InlineHeader {...props} />
          </div>
          <div className="mt-5">
            <Blocks {...props} />
          </div>
          {where.length ? (
            <MetaLine
              items={where}
              align="left"
              className="mt-4 justify-between border-t border-(--p-border) pt-3"
            />
          ) : null}
        </div>
      );
    }

    case "poster":
      return (
        <div className="px-1 pt-2 pb-2">
          <div data-in="">
            <PosterHeader {...props} />
          </div>
          <div className="mt-9">
            <Blocks {...props} />
          </div>
        </div>
      );

    case "index":
      return (
        <div className="px-1 pt-2 pb-2">
          <div data-in="">
            <IndexHeader {...props} />
          </div>
          <div className="mt-8">
            <Blocks {...props} />
          </div>
        </div>
      );

    // On phones the picture fills the top and melts into the page; on wide screens it stands
    // beside everything else.
    case "cover":
      return (
        <div className="@3xl:grid @3xl:grid-cols-2 @3xl:items-start @3xl:gap-10">
          <CoverPicture {...props} />
          <div className="relative -mt-24 px-5 pb-2 @3xl:mt-0 @3xl:px-0 @3xl:pt-4">
            <div data-in="">
              <CoverHeader {...props} />
            </div>
            <div className="mt-6">
              <Blocks {...props} />
            </div>
          </div>
        </div>
      );

    default: {
      const carded = layout === "card" || layout === "split";
      const split = layout === "split";
      const open = !carded || bare;
      return (
        <div
          data-profile-card={open ? undefined : ""}
          className={cn(
            open ? "px-1 pt-4 pb-2" : cn(pane, "px-5 pt-7 pb-5 sm:px-7"),
            split &&
              "@3xl:grid @3xl:grid-cols-[17rem_minmax(0,1fr)] @3xl:items-start @3xl:gap-10 @3xl:p-10",
          )}
        >
          <div data-in="" className={cn(split && "@3xl:sticky @3xl:top-10")}>
            <Header
              {...props}
              bleed={
                layout === "card" && !open
                  ? "-mx-5 -mt-7 w-[calc(100%+2.5rem)] sm:-mx-7 sm:w-[calc(100%+3.5rem)]"
                  : undefined
              }
            />
          </div>
          <div className={cn("mt-6", split && "@3xl:mt-0")}>
            <Blocks {...props} />
          </div>
        </div>
      );
    }
  }
}
