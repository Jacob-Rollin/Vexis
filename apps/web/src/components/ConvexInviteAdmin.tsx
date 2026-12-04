"use client";

import { useState, type FormEvent } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";

/**
 * Admin page: mint and list unused one-use invite codes.
 * Only mounts when the signed-in profile is admin.
 * Pass `isAdmin` from the parent gate so we do not double-subscribe `amIAdmin`.
 */
export default function ConvexInviteAdmin({
  isAdmin = true,
}: {
  /** Parent already resolved admin via `amIAdmin` — default true when gated. */
  isAdmin?: boolean;
}) {
  const unused = useQuery(
    api.inviteCodes.listUnused,
    isAdmin ? {} : "skip",
  );
  const mint = useMutation(api.inviteCodes.mint);
  const [count, setCount] = useState(1);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [lastMinted, setLastMinted] = useState<string[]>([]);

  if (isAdmin !== true) return null;

  async function onMint(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setHint(null);
    try {
      const codes = await mint({ count });
      setLastMinted(codes);
      setHint(
        codes.length === 1
          ? "Minted 1 invite code"
          : `Minted ${codes.length} invite codes`,
      );
    } catch (err) {
      setHint(err instanceof Error ? err.message : "Could not mint codes");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="hub-section" aria-labelledby="invite-admin-heading">
      <h2 id="invite-admin-heading">Admin · Invite codes</h2>
      <p className="hub-lede">
        One-use signup codes. Used codes are deleted and disappear from this
        list.
      </p>

      <form
        onSubmit={onMint}
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "0.75rem",
          alignItems: "end",
          marginBottom: "1rem",
        }}
      >
        <label className="vx-field" style={{ margin: 0 }}>
          <span>Mint batch</span>
          <input
            type="number"
            min={1}
            max={25}
            value={count}
            onChange={(e) =>
              setCount(Math.min(25, Math.max(1, Number(e.target.value) || 1)))
            }
            disabled={busy}
            style={{ width: "5rem" }}
          />
        </label>
        <button type="submit" className="vx-cta" disabled={busy}>
          {busy ? "Minting…" : "Create codes"}
        </button>
      </form>

      {hint ? (
        <p className="hub-lede" role="status">
          {hint}
        </p>
      ) : null}

      {lastMinted.length > 0 ? (
        <div style={{ marginBottom: "1rem" }}>
          <p className="hub-eyebrow">Just minted</p>
          <ul
            style={{
              listStyle: "none",
              padding: 0,
              margin: 0,
              fontFamily: "ui-monospace, monospace",
              display: "grid",
              gap: "0.35rem",
            }}
          >
            {lastMinted.map((code) => (
              <li key={code}>
                <code>{code}</code>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="hub-eyebrow">Unused ({unused?.length ?? "…"})</p>
      {unused === undefined ? (
        <p className="hub-lede">Loading…</p>
      ) : unused.length === 0 ? (
        <p className="hub-lede">No unused codes — mint a batch above.</p>
      ) : (
        <ul
          style={{
            listStyle: "none",
            padding: 0,
            margin: 0,
            fontFamily: "ui-monospace, monospace",
            display: "grid",
            gap: "0.35rem",
          }}
        >
          {unused.map(
            (row: {
              id: string;
              code: string;
              grantsAdmin: boolean;
              createdAt: number;
            }) => (
              <li key={row.id}>
                <code>{row.code}</code>
                {row.grantsAdmin ? (
                  <span className="hub-lede"> · grants admin</span>
                ) : null}
              </li>
            ),
          )}
        </ul>
      )}
    </section>
  );
}
