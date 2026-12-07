/**
 * Forward RA / medal unlocks to the in-game Guide overlay + OS toast.
 * Shell MedalToast sits behind RetroArch; cheevos placards are hidden in
 * seamless cfg — this is the live notification path during play.
 */

export type InGameMedalToastPayload = {
  medalId: string;
  title: string;
  description?: string;
  vxValue: number;
  tier?: string;
  vxScore?: number;
  syncLevel?: number;
  gameTitle?: string;
  iconName?: string;
};

export function notifyInGameMedalUnlock(
  payload: InGameMedalToastPayload,
): void {
  const api = window.retroConsole?.overlay;
  if (!api?.notifyMedal) return;
  void api.notifyMedal(payload).catch(() => {
    // Main / overlay may be mid-teardown.
  });
}
