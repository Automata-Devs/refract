import type { ProfileViewData } from "@/components/profile/profile-view";
import type { EditorBlock } from "./blocks-editor";
import type { EditorData } from "./editor-data";

/** The page as a preview shows it, with changes that aren't saved yet laid over it. */
export function pageData(
  props: EditorData,
  draft: Pick<EditorData, "details" | "extras" | "theme"> = props,
  blocks: EditorBlock[] = props.blocks.filter((b) => b.visible && !b.flagged),
): ProfileViewData {
  return {
    id: props.id,
    slug: props.slug,
    ...draft.details,
    theme: draft.theme,
    extras: draft.extras,
    avatarKey: props.avatarKey,
    blocks,
    badges: props.badges,
    viewCount: props.viewCount,
    joinedAt: props.joinedAt,
    premium: props.premium,
    uid: props.uid,
    team: props.team,
  };
}
