import { VexisAvatar } from "@retro-gaming/shared"; // pragma: allowlist secret
import { AVATAR_POOL, type AvatarOption } from "../lib/avatars";

type Props = {
  selectedId: string | null;
  onSelect: (avatar: AvatarOption) => void;
  disabled?: boolean;
};

export default function AvatarPicker({ selectedId, onSelect, disabled }: Props) {
  return (
    <div className="avatar-pool" role="listbox" aria-label="Avatar pool">
      {AVATAR_POOL.map((avatar) => {
        const selected = selectedId === avatar.id;
        return (
          <button
            key={avatar.id}
            type="button"
            role="option"
            aria-selected={selected}
            disabled={disabled}
            className={`avatar-pool-item console-focusable ${selected ? "is-selected" : ""}`}
            data-console-focus={`avatar-${avatar.id}`}
            onClick={() => onSelect(avatar)}
            title={avatar.name}
          >
            <VexisAvatar /* pragma: allowlist secret */ src={avatar.src} size={56} alt="" />
            <span>{avatar.name}</span>
          </button>
        );
      })}
    </div>
  );
}
