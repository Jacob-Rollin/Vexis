"use client";

import { isConvexConfigured } from "@retro-gaming/shared";
import ConvexMultiplayerHubView from "./ConvexMultiplayerHubView";
import MultiplayerHubView from "./MultiplayerHubView";

export default function MultiplayerPageSwitch() {
  if (isConvexConfigured()) return <ConvexMultiplayerHubView />;
  return <MultiplayerHubView />;
}
