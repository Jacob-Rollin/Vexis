"use client";

import { useState } from "react";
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

export type AvatarChromeOpenSection = "color" | "fx" | null;

export type AvatarChromePickerProps = {
  value: string | null;
  onChange: (packed: string | null) => void;
  syncLevel: number;
  hasApexMedal?: boolean;
  previewSrc?: string | null;
  disabled?: boolean;
  /** Prefix for `data-console-focus` (desktop pad). */
  focusPrefix?: string;
  /**
   * Controlled Select→list section (desktop Edit Profile). When omitted, each
   * row stays self-managed for web / uncontrolled callers.
   */
  openSection?: AvatarChromeOpenSection;
  onOpenSectionChange?: (next: AvatarChromeOpenSection) => void;
  /** Fired when list open/close changes focusable nodes (desktop harvest). */
  onLayoutChange?: () => void;
};

function toggleFx(
  chrome: EquippedAvatarChrome,
  id: AvatarFxId,
): EquippedAvatarChrome {
  const has = chrome.fx.includes(id);
  const fx = has ? chrome.fx.filter((x) => x !== id) : [...chrome.fx, id];
  return { ...chrome, fx };
}

function colorLabel(chrome: EquippedAvatarChrome): string {
  if (!chrome.color) return "None";
  return AVATAR_COLORS.find((c) => c.id === chrome.color)?.label ?? chrome.color;
}

function fxLabel(chrome: EquippedAvatarChrome): string {
  if (chrome.fx.length === 0) return "None";
  return chrome.fx
    .map((id) => AVATAR_FX.find((f) => f.id === id)?.label ?? id)
    .join(" + ");
}

/**
 * Two pad-friendly rows: Frame color, then Frame effect.
 * Collapsed shows current preview + name; Select opens a vertical list
 * (None/Default first). Locked chips keep the lock plate.
 */
export function AvatarChromePicker({
  value,
  onChange,
  syncLevel,
  hasApexMedal = false,
  previewSrc = null,
  disabled = false,
  focusPrefix = "avatar-chrome",
  openSection: openSectionProp,
  onOpenSectionChange,
  onLayoutChange,
}: AvatarChromePickerProps) {
  const chrome = parseAvatarFrame(value);
  const packedPreview = serializeAvatarFrame(chrome);
  const uncontrolled = openSectionProp === undefined;
  const [localOpen, setLocalOpen] = useState<AvatarChromeOpenSection>(null);
  const openSection = uncontrolled ? localOpen : openSectionProp;

  function setOpenSection(next: AvatarChromeOpenSection) {
    if (uncontrolled) setLocalOpen(next);
    onOpenSectionChange?.(next);
    onLayoutChange?.();
  }

  function commit(next: EquippedAvatarChrome) {
    onChange(serializeAvatarFrame(next));
  }

  function pickColor(id: AvatarColorId | null) {
    if (disabled) return;
    if (id && !avatarColorUnlocked(id, syncLevel, { hasApexMedal })) return;
    const fx =
      id == null ? chrome.fx.filter((f) => f !== "pulse") : chrome.fx;
    commit({ color: id, fx });
    setOpenSection(null);
  }

  function pickFx(id: AvatarFxId | null) {
    if (disabled) return;
    if (id == null) {
      commit({ ...chrome, fx: [] });
      setOpenSection(null);
      return;
    }
    if (!avatarFxUnlocked(id, syncLevel)) return;
    if (id === "pulse" && !chrome.color) return;
    commit(toggleFx(chrome, id));
    // Stay open so Pulse/CRT/Sparkle can be layered; Done / B closes.
    onLayoutChange?.();
  }

  function toggleSection(section: "color" | "fx") {
    if (disabled) return;
    // Select / Done only — picks close via setOpenSection(null) without a second cue.
    setOpenSection(openSection === section ? null : section);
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

      <section
        className="avatar-chrome-section"
        aria-labelledby={`${focusPrefix}-color-heading`}
      >
        <p className="avatar-chrome-label" id={`${focusPrefix}-color-heading`}>
          Frame color
        </p>
        <div className="profile-edit-pick-summary">
          <span className="profile-edit-pick-thumb" aria-hidden>
            <VexisAvatar /* pragma: allowlist secret */
              src={previewSrc}
              size={40}
              frameId={serializeAvatarFrame({
                color: chrome.color,
                fx: [],
              })}
            />
          </span>
          <span className="profile-edit-pick-meta">
            <strong>{colorLabel(chrome)}</strong>
            <span>{chrome.color ? "Equipped" : "Ringless"}</span>
          </span>
          <button
            type="button"
            className="profile-edit-pick-select"
            data-console-focus={`${focusPrefix}-color-select`}
            disabled={disabled}
            aria-expanded={openSection === "color"}
            onClick={() => toggleSection("color")}
          >
            {openSection === "color" ? "Done" : "Select"}
          </button>
        </div>
        {openSection === "color" ? (
          <ul
            className="profile-edit-pick-list"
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
                className={`profile-edit-pick-row${!chrome.color ? " is-active" : ""}`}
                onClick={() => pickColor(null)}
              >
                <span className="profile-edit-pick-row-thumb" aria-hidden>
                  <VexisAvatar /* pragma: allowlist secret */
                    src={previewSrc}
                    size={36}
                    frameId={null}
                  />
                </span>
                <span className="profile-edit-pick-row-copy">
                  <span className="profile-edit-pick-row-label">None</span>
                  <span className="profile-edit-pick-row-meta">Ringless</span>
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
                    className={`profile-edit-pick-row${active ? " is-active" : ""}${!unlocked ? " is-locked" : ""}`}
                    onClick={() => pickColor(color.id)}
                  >
                    <span className="profile-edit-pick-row-thumb" aria-hidden>
                      <VexisAvatar /* pragma: allowlist secret */
                        src={previewSrc}
                        size={36}
                        frameId={serializeAvatarFrame({
                          color: color.id,
                          fx: [],
                        })}
                      />
                      {!unlocked ? <FrameLockBadge /> : null}
                    </span>
                    <span className="profile-edit-pick-row-copy">
                      <span className="profile-edit-pick-row-label">
                        {color.label}
                      </span>
                      <span className="profile-edit-pick-row-meta">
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
        ) : null}
      </section>

      <section
        className="avatar-chrome-section"
        aria-labelledby={`${focusPrefix}-fx-heading`}
      >
        <p className="avatar-chrome-label" id={`${focusPrefix}-fx-heading`}>
          Frame effect
        </p>
        <div className="profile-edit-pick-summary">
          <span className="profile-edit-pick-thumb" aria-hidden>
            <VexisAvatar /* pragma: allowlist secret */
              src={previewSrc}
              size={40}
              frameId={serializeAvatarFrame({
                color: chrome.color ?? (chrome.fx.includes("pulse") ? "indigo" : null),
                fx: chrome.fx.length ? chrome.fx : [],
              })}
            />
          </span>
          <span className="profile-edit-pick-meta">
            <strong>{fxLabel(chrome)}</strong>
            <span>{chrome.fx.length ? "Equipped" : "No effect"}</span>
          </span>
          <button
            type="button"
            className="profile-edit-pick-select"
            data-console-focus={`${focusPrefix}-fx-select`}
            disabled={disabled}
            aria-expanded={openSection === "fx"}
            onClick={() => toggleSection("fx")}
          >
            {openSection === "fx" ? "Done" : "Select"}
          </button>
        </div>
        {openSection === "fx" ? (
          <ul
            className="profile-edit-pick-list"
            role="listbox"
            aria-label="Frame effect"
          >
            <li>
              <button
                type="button"
                role="option"
                aria-selected={chrome.fx.length === 0}
                disabled={disabled}
                data-console-focus={`${focusPrefix}-fx-none`}
                className={`profile-edit-pick-row${chrome.fx.length === 0 ? " is-active" : ""}`}
                onClick={() => pickFx(null)}
              >
                <span className="profile-edit-pick-row-thumb" aria-hidden>
                  <VexisAvatar /* pragma: allowlist secret */
                    src={previewSrc}
                    size={36}
                    frameId={serializeAvatarFrame({
                      color: chrome.color,
                      fx: [],
                    })}
                  />
                </span>
                <span className="profile-edit-pick-row-copy">
                  <span className="profile-edit-pick-row-label">None</span>
                  <span className="profile-edit-pick-row-meta">Clear effects</span>
                </span>
              </button>
            </li>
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
                    className={`profile-edit-pick-row${active ? " is-active" : ""}${blocked ? " is-locked" : ""}`}
                    onClick={() => pickFx(fx.id)}
                  >
                    <span className="profile-edit-pick-row-thumb" aria-hidden>
                      <VexisAvatar /* pragma: allowlist secret */
                        src={previewSrc}
                        size={36}
                        frameId={serializeAvatarFrame({
                          color:
                            chrome.color ??
                            (fx.id === "pulse" ? "indigo" : null),
                          fx: [fx.id],
                        })}
                      />
                      {blocked ? <FrameLockBadge /> : null}
                    </span>
                    <span className="profile-edit-pick-row-copy">
                      <span className="profile-edit-pick-row-label">
                        {fx.label}
                      </span>
                      <span className="profile-edit-pick-row-meta">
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
        ) : null}
      </section>
    </div>
  );
}

export default AvatarChromePicker;
