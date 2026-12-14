"use client";

import { Lock } from "lucide-react";
import { VexisAvatar } from "./VexisAvatar"; // pragma: allowlist secret
import {
  AVATAR_COLORS,
  AVATAR_FX,
  avatarColorUnlocked,
  avatarFrameUnlockShortLabel,
  avatarFxUnlocked,
  equippedChromeLabel,
  parseAvatarFrame,
  serializeAvatarFrame,
  type AvatarColorId,
  type AvatarFxId,
  type EquippedAvatarChrome,
} from "../profile/avatarFrames";

/** Same centered lock + plate on every locked color/effect chip. */
function FrameLockBadge() {
  return (
    <span className="profile-edit-frame-lock" aria-hidden>
      <Lock className="profile-edit-frame-lock-icon" size={12} strokeWidth={2.4} />
      <span className="profile-edit-frame-lock-label">Locked</span>
    </span>
  );
}

export type AvatarChromePickerProps = {
  value: string | null;
  onChange: (packed: string | null) => void;
  syncLevel: number;
  hasApexMedal?: boolean;
  previewSrc?: string | null;
  disabled?: boolean;
  /** Prefix for `data-console-focus` (desktop pad). */
  focusPrefix?: string;
};

function toggleFx(
  chrome: EquippedAvatarChrome,
  id: AvatarFxId,
): EquippedAvatarChrome {
  const has = chrome.fx.includes(id);
  const fx = has ? chrome.fx.filter((x) => x !== id) : [...chrome.fx, id];
  return { ...chrome, fx };
}

/**
 * Two pad-friendly rows: Frame color, then Frame effect.
 * Same `profile-edit-frame` selection chrome — not a combined picker.
 * CRT and Sparkle stay independently togglable (never auto-stack).
 */
export function AvatarChromePicker({
  value,
  onChange,
  syncLevel,
  hasApexMedal = false,
  previewSrc = null,
  disabled = false,
  focusPrefix = "avatar-chrome",
}: AvatarChromePickerProps) {
  const chrome = parseAvatarFrame(value);
  const packedPreview = serializeAvatarFrame(chrome);

  function commit(next: EquippedAvatarChrome) {
    onChange(serializeAvatarFrame(next));
  }

  function pickColor(id: AvatarColorId | null) {
    if (disabled) return;
    if (id && !avatarColorUnlocked(id, syncLevel, { hasApexMedal })) return;
    const fx =
      id == null ? chrome.fx.filter((f) => f !== "pulse") : chrome.fx;
    commit({ color: id, fx });
  }

  function pickFx(id: AvatarFxId) {
    if (disabled) return;
    if (!avatarFxUnlocked(id, syncLevel)) return;
    if (id === "pulse" && !chrome.color) return;
    commit(toggleFx(chrome, id));
  }

  return (
    <div className="avatar-chrome-picker">
      <div className="profile-edit-frame-preview">
        <VexisAvatar /* pragma: allowlist secret */
          src={previewSrc}
          size={72}
          frameId={packedPreview}
        />
        <div className="profile-edit-frame-preview-meta">
          <strong>{equippedChromeLabel(chrome)}</strong>
          <span>Equipped</span>
        </div>
      </div>

      <section className="avatar-chrome-section" aria-labelledby={`${focusPrefix}-color-heading`}>
        <p className="avatar-chrome-label" id={`${focusPrefix}-color-heading`}>
          Frame color
        </p>
        <ul
          className="profile-edit-frames"
          role="listbox"
          aria-label="Frame color"
        >
          <li>
            <button
              type="button"
              role="option"
              aria-selected={!chrome.color}
              disabled={disabled}
              data-console-focus={`${focusPrefix}-color-none`}
              className={`profile-edit-frame${!chrome.color ? " is-active" : ""}`}
              onClick={() => pickColor(null)}
            >
              <span className="profile-edit-frame-swatch" aria-hidden>
                <VexisAvatar /* pragma: allowlist secret */
                  src={previewSrc}
                  size={48}
                  frameId={null}
                />
              </span>
              <span className="profile-edit-frame-copy">
                <span className="profile-edit-frame-label">None</span>
                <span className="profile-edit-frame-meta">
                  {!chrome.color ? "Equipped" : "Ringless"}
                </span>
              </span>
            </button>
          </li>
          {AVATAR_COLORS.map((color) => {
            const unlocked = avatarColorUnlocked(color.id, syncLevel, {
              hasApexMedal,
            });
            const active = chrome.color === color.id;
            return (
              <li key={color.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  aria-disabled={!unlocked}
                  title={
                    unlocked
                      ? color.description
                      : avatarFrameUnlockShortLabel(color)
                  }
                  disabled={disabled}
                  data-console-focus={`${focusPrefix}-color-${color.id}`}
                  className={`profile-edit-frame${active ? " is-active" : ""}${!unlocked ? " is-locked" : ""}`}
                  onClick={() => pickColor(color.id)}
                >
                  <span className="profile-edit-frame-swatch" aria-hidden>
                    <VexisAvatar /* pragma: allowlist secret */
                      src={previewSrc}
                      size={48}
                      frameId={serializeAvatarFrame({
                        color: color.id,
                        fx: [],
                      })}
                    />
                    {!unlocked ? <FrameLockBadge /> : null}
                  </span>
                  <span className="profile-edit-frame-copy">
                    <span className="profile-edit-frame-label">
                      {color.label}
                    </span>
                    <span className="profile-edit-frame-meta">
                      {unlocked
                        ? active
                          ? "Equipped"
                          : "A · Equip"
                        : avatarFrameUnlockShortLabel(color)}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="avatar-chrome-section" aria-labelledby={`${focusPrefix}-fx-heading`}>
        <p className="avatar-chrome-label" id={`${focusPrefix}-fx-heading`}>
          Frame effect
        </p>
        <ul
          className="profile-edit-frames"
          role="listbox"
          aria-label="Frame effect"
        >
          {AVATAR_FX.map((fx) => {
            const unlocked = avatarFxUnlocked(fx.id, syncLevel);
            const needsColor = fx.id === "pulse" && !chrome.color;
            const active = chrome.fx.includes(fx.id);
            const blocked = !unlocked || needsColor;
            return (
              <li key={fx.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  aria-disabled={blocked}
                  title={
                    !unlocked
                      ? avatarFrameUnlockShortLabel(fx)
                      : needsColor
                        ? "Equip a color first"
                        : fx.description
                  }
                  disabled={disabled}
                  data-console-focus={`${focusPrefix}-fx-${fx.id}`}
                  className={`profile-edit-frame${active ? " is-active" : ""}${blocked ? " is-locked" : ""}`}
                  onClick={() => pickFx(fx.id)}
                >
                  <span className="profile-edit-frame-swatch" aria-hidden>
                    <VexisAvatar /* pragma: allowlist secret */
                      src={previewSrc}
                      size={48}
                      frameId={serializeAvatarFrame({
                        color:
                          chrome.color ??
                          (fx.id === "pulse" ? "indigo" : null),
                        fx: [fx.id],
                      })}
                    />
                    {blocked ? <FrameLockBadge /> : null}
                  </span>
                  <span className="profile-edit-frame-copy">
                    <span className="profile-edit-frame-label">{fx.label}</span>
                    <span className="profile-edit-frame-meta">
                      {!unlocked
                        ? avatarFrameUnlockShortLabel(fx)
                        : needsColor
                          ? "Needs color"
                          : active
                            ? "On"
                            : "Off"}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

export default AvatarChromePicker;
