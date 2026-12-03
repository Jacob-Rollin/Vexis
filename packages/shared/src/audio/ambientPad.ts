/**
 * Compatibility entry — ambient lives in AmbientAudio.ts / SoundEngine.ts.
 * Keep this path stable for Vite aliases + existing imports.
 */
export {
  startAmbientPad,
  stopAmbientPad,
  setAmbientPadDucked,
  isAmbientPadRunning,
  getAmbientPadPack,
  setAmbientPadPack,
} from "./AmbientAudio";
