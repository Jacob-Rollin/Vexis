/** Re-export shared library display helpers for the desktop shell. */
export {
  binBasenameOwnedByCue,
  collapseCueLessMultiTrackBins,
  collapseLibraryMultiFileSets,
  collapseMultiDiscSets,
  dedupeBinWhenCueExists,
  displayConsoleSystem,
  gameDisplayTitle,
  listMultiDiscPlayOptions,
  multiDiscStemAndNumber,
  multiTrackStemAndNumber,
  romBasename,
  romDirname,
} from "@retro-gaming/shared";
export type { MultiDiscPlayOption } from "@retro-gaming/shared";
