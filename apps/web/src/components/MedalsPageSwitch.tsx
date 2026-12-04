"use client";

import { isConvexConfigured } from "@retro-gaming/shared";
import ConvexMedalsHubView from "./ConvexMedalsHubView";
import MedalsHubView from "./MedalsHubView";

export default function MedalsPageSwitch() {
  if (isConvexConfigured()) return <ConvexMedalsHubView />;
  return <MedalsHubView />;
}
