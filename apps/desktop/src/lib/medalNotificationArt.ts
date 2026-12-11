/**
 * Resolve MedalBadge imageSrc for Friends / Notifications medal rows.
 * Achievement id ≠ RA BadgeName — never invent CDN paths from `ra-{id}` alone
 * (that swapped icons after #311; Jacob 0.2.86 dogfood).
 */

import {
  healRaBadgeArtUrl,
  peekRaBadgeUrlForAchievement,
  raBadgeUrl,
} from "@retro-gaming/shared";
import {
  medalIdFromNotification,
  type ShellNotification,
} from "./notifications";

export function resolveMedalNotificationImageSrc(
  item: Pick<ShellNotification, "kind" | "id" | "medalId" | "badgeUrl">,
): string | null {
  if (item.kind !== "medal") return null;
  const stored = healRaBadgeArtUrl(item.badgeUrl ?? null);
  if (stored) return stored;
  const medalId = medalIdFromNotification(item);
  if (!medalId || !/^ra-\d+$/i.test(medalId)) return null;
  const peeked = peekRaBadgeUrlForAchievement(medalId);
  if (!peeked) return null;
  return healRaBadgeArtUrl(peeked) ?? raBadgeUrl(peeked);
}
