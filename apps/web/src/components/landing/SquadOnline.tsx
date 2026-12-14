"use client";

import Link from "next/link";
import { VexisAvatar } from "@retro-gaming/shared"; // pragma: allowlist secret

const SQUAD = [
  {
    name: "KeelRunner",
    game: "Neon Drift",
    avatar: "/avatars/avatar-01.png",
    vx: 1840,
  },
  {
    name: "PadFox",
    game: "Star Keel",
    avatar: "/avatars/avatar-07.png",
    vx: 920,
  },
  {
    name: "CouchNova",
    game: "Pixel Tide",
    avatar: "/avatars/avatar-22.png",
    vx: 2510,
  },
] as const;

/** Landing mock — Join Co-Op routes to the real multiplayer hub (not a dead control). */
export default function SquadOnline() {
  return (
    <div className="squad-widget">
      <div className="squad-widget-head">
        <span className="squad-widget-live" />
        <span className="squad-widget-title">Squad Online</span>
        <span className="squad-widget-count">{SQUAD.length}</span>
      </div>
      <ul className="squad-widget-list">
        {SQUAD.map((friend) => (
          <li key={friend.name} className="squad-friend">
            <div className="squad-friend-avatar">
              <VexisAvatar /* pragma: allowlist secret */ src={friend.avatar} size={40} alt="" />
              <span className="squad-friend-online" />
            </div>
            <div className="squad-friend-meta">
              <p className="squad-friend-name">{friend.name}</p>
              <p className="squad-friend-playing">
                Now Playing · {friend.game}
              </p>
            </div>
            <div className="squad-friend-actions">
              <span className="squad-vx" title="VX score">
                <span>VX</span> {friend.vx.toLocaleString()}
              </span>
              <Link
                href={`/login?next=${encodeURIComponent("/multiplayer")}`}
                className="squad-join"
              >
                Join Co-Op
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
