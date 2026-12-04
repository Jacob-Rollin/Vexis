"use client";

import Link from "next/link";
import { useConvexAuth, useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import ConvexInviteAdmin from "./ConvexInviteAdmin";
import SiteChrome from "./SiteChrome";

/**
 * Dedicated Admin surface — invite mint/list (admins only).
 * Reached from the signed-in profile-badge dropdown, not the profile body.
 */
export default function ConvexAdminView() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const isAdmin = useQuery(
    api.inviteCodes.amIAdmin,
    isAuthenticated ? {} : "skip",
  );

  return (
    <SiteChrome active="admin">
      <main className="hub-page">
        {isLoading || (isAuthenticated && isAdmin === undefined) ? (
          <div className="hub-empty">
            <p>Loading…</p>
          </div>
        ) : !isAuthenticated ? (
          <div className="hub-empty">
            <p className="hub-empty-title">Sign in required</p>
            <p className="hub-lede">Admin tools need a signed-in account.</p>
            <div className="hub-cta-row">
              <Link href="/login" className="vx-cta">
                Sign in
              </Link>
            </div>
          </div>
        ) : isAdmin !== true ? (
          <div className="hub-empty">
            <p className="hub-empty-title">Admin only</p>
            <p className="hub-lede">
              You do not have access to invite-code tools on this account.
            </p>
            <div className="hub-cta-row">
              <Link href="/profile" className="vx-ghost">
                Back to profile
              </Link>
            </div>
          </div>
        ) : (
          <>
            <header className="hub-hero">
              <p className="hub-eyebrow">Owner tools</p>
              <h1>Admin</h1>
              <p className="hub-lede">
                Mint and review one-use signup invite codes.
              </p>
            </header>
            <ConvexInviteAdmin isAdmin={isAdmin === true} />
          </>
        )}
      </main>
    </SiteChrome>
  );
}
