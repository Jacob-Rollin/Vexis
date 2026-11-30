import type { LegalSection } from "@retro-gaming/shared";

/** Shared effective date for Terms / Privacy / Legal Notice. */
export const LEGAL_EFFECTIVE_DATE = "November 30, 2026";

export const TERMS_SECTIONS: LegalSection[] = [
  {
    id: "agreement",
    title: "Agreement",
    content: (
      <>
        <p>
          These Terms of Service (&quot;Terms&quot;) govern your use of the
          Vexis companion website, Windows desktop console app, and related
          services operated by Jacob Rollin (&quot;Vexis,&quot; &quot;we,&quot;
          &quot;us&quot;). By creating an account or using Vexis, you agree to
          these Terms.
        </p>
      </>
    ),
  },
  {
    id: "byo-files",
    title: "Bring-your-own files",
    content: (
      <>
        <p>
          Vexis is a bring-your-own-files platform. You must supply your own
          game dumps, ROMs, ISOs, BIOS/firmware, and emulator software on your
          own machine. Vexis does not bundle, host, download, sell, or link to
          copyrighted game files.
        </p>
        <p>
          You are solely responsible for ensuring you have the legal right to
          use any files you point Vexis or third-party emulators at. Do not
          upload, share, or distribute copyrighted ROMs, ISOs, or BIOS through
          Vexis accounts, chat, or storage.
        </p>
      </>
    ),
  },
  {
    id: "accounts",
    title: "Accounts",
    content: (
      <>
        <p>
          Companion accounts use Appwrite Auth (email and password). You must
          provide accurate information, keep credentials secure, and are
          responsible for activity under your account. Profile data (display
          name, username, avatar, presence, Medals / VX progress) is stored in
          Appwrite Databases and Storage as described in the{" "}
          <a href="/privacy">Privacy Policy</a>.
        </p>
      </>
    ),
  },
  {
    id: "acceptable-use",
    title: "Acceptable use",
    content: (
      <>
        <p>You agree not to:</p>
        <ul>
          <li>Upload or distribute copyrighted game files via Vexis</li>
          <li>Harass others, spam, or abuse friends / chat features</li>
          <li>Attempt unauthorized access to Appwrite, Cloudflare, or other users&apos; data</li>
          <li>Reverse-engineer or disrupt the service except as allowed by law</li>
          <li>Misrepresent your identity or Medals / VX progress</li>
        </ul>
      </>
    ),
  },
  {
    id: "desktop-software",
    title: "Desktop software",
    content: (
      <>
        <p>
          The Vexis Windows app is licensed for personal use on devices you
          own or control. Updates may be delivered via GitHub Releases /
          electron-updater. Emulators (for example RetroArch) are separate
          third-party software you install and configure yourself.
        </p>
      </>
    ),
  },
  {
    id: "ip",
    title: "Intellectual property",
    content: (
      <>
        <p>
          Vexis branding, UI, and software (excluding your files and
          third-party emulators) remain our property. Console and game names
          mentioned for compatibility are trademarks of their respective
          owners — no affiliation is implied.
        </p>
      </>
    ),
  },
  {
    id: "disclaimers",
    title: "Disclaimers",
    content: (
      <>
        <p>
          Vexis is provided &quot;as is&quot; without warranties of any kind.
          We do not warrant uninterrupted availability, emulator
          compatibility, or that Medals / multiplayer features will meet your
          expectations. Use of emulators and game files is at your own risk.
        </p>
      </>
    ),
  },
  {
    id: "liability",
    title: "Limitation of liability",
    content: (
      <>
        <p>
          To the fullest extent permitted by law, Vexis and its operator are
          not liable for indirect, incidental, or consequential damages, or
          for loss of data, game progress, or files arising from use of the
          service or third-party emulators.
        </p>
      </>
    ),
  },
  {
    id: "termination",
    title: "Termination",
    content: (
      <>
        <p>
          We may suspend or terminate accounts that violate these Terms or
          applicable law. You may stop using Vexis and request account
          deletion as described in the Privacy Policy.
        </p>
      </>
    ),
  },
  {
    id: "changes",
    title: "Changes",
    content: (
      <>
        <p>
          We may update these Terms. The effective date at the top of this
          page will change when we do. Continued use after updates constitutes
          acceptance of the revised Terms.
        </p>
      </>
    ),
  },
  {
    id: "contact",
    title: "Contact",
    content: (
      <>
        <p>
          Questions about these Terms: open an issue on the{" "}
          <a
            href="https://github.com/Jacob-Rollin/Vexis"
            rel="noopener noreferrer"
            target="_blank"
          >
            Vexis GitHub repository
          </a>{" "}
          or contact the project maintainer listed there.
        </p>
      </>
    ),
  },
];

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    id: "overview",
    title: "Overview",
    content: (
      <>
        <p>
          This Privacy Policy explains what Vexis collects, how it is stored,
          and the choices you have. Vexis is a social companion + Windows
          console launcher. We do not want or store your ROMs or BIOS files.
        </p>
      </>
    ),
  },
  {
    id: "collect",
    title: "Information we collect",
    content: (
      <>
        <p>Depending on how you use Vexis, we may process:</p>
        <ul>
          <li>Account email, password (hashed by Auth), and display profile fields</li>
          <li>Avatar images you upload</li>
          <li>Presence / status, friends, messages, and lobby metadata</li>
          <li>Medals unlocks, VX score, and Sync Level</li>
          <li>Technical logs from hosting (IP, user agent) via our edge provider</li>
        </ul>
      </>
    ),
  },
  {
    id: "appwrite",
    title: "Appwrite Auth, Databases, and Storage",
    content: (
      <>
        <p>
          Vexis uses <strong>Appwrite Cloud</strong> (not Supabase) as the
          active backend:
        </p>
        <ul>
          <li>
            <strong>Auth</strong> — email/password sessions for companion and
            desktop sign-in
          </li>
          <li>
            <strong>Databases</strong> — profiles, friendships, messages,
            session metadata, Medals / VX progress (no ROM blobs)
          </li>
          <li>
            <strong>Storage</strong> — avatar images in the avatars bucket
          </li>
          <li>
            <strong>Realtime</strong> — presence and social updates when enabled
          </li>
        </ul>
        <p>
          Data resides in the Appwrite project configured for Vexis. We do not
          operate a separate Supabase production backend.
        </p>
      </>
    ),
  },
  {
    id: "cloudflare",
    title: "Cloudflare",
    content: (
      <>
        <p>
          The companion website is deployed as static assets on{" "}
          <strong>Cloudflare</strong> (Workers / Pages-style hosting). Cloudflare
          may process standard request metadata (IP address, TLS info, user
          agent) to deliver and protect the site. See Cloudflare&apos;s own
          privacy documentation for edge processing details.
        </p>
      </>
    ),
  },
  {
    id: "integrations",
    title: "Optional integrations",
    content: (
      <>
        <p>
          If you connect optional services (for example RetroAchievements
          credentials stored on your profile for sync), those credentials are
          used only to provide the feature you enable. Third-party services
          have their own privacy policies; we do not control their processing.
        </p>
      </>
    ),
  },
  {
    id: "webrtc",
    title: "Peer-to-peer WebRTC",
    content: (
      <>
        <p>
          Universal multiplayer / voice features may use peer-to-peer{" "}
          <strong>WebRTC</strong> between players. Media and controller streams
          travel between peers (and any transient signaling needed to connect).
          Vexis does <strong>not</strong> store WebRTC media streams, voice
          recordings, or gameplay video on Appwrite or Cloudflare as part of
          normal operation.
        </p>
      </>
    ),
  },
  {
    id: "local",
    title: "Local device data",
    content: (
      <>
        <p>
          The Windows app keeps library paths, emulator settings, and similar
          preferences on your device. Game files stay under folders you choose.
          Local storage / preferences in the browser may remember UI choices
          (for example mute toggles).
        </p>
      </>
    ),
  },
  {
    id: "retention",
    title: "Retention",
    content: (
      <>
        <p>
          We retain account and profile data while your account is active.
          After deletion requests, we remove Appwrite account data and related
          documents within a reasonable period, except where we must keep
          limited records for security or legal obligations.
        </p>
      </>
    ),
  },
  {
    id: "choices",
    title: "Your choices",
    content: (
      <>
        <p>
          You can update profile fields in the app, sign out at any time, and
          request deletion via the project maintainer / GitHub. Do not put
          sensitive secrets in public profile fields.
        </p>
      </>
    ),
  },
  {
    id: "children",
    title: "Children",
    content: (
      <>
        <p>
          Vexis is not directed at children under 13. If you believe a child
          has created an account, contact us so we can delete it.
        </p>
      </>
    ),
  },
  {
    id: "changes",
    title: "Changes",
    content: (
      <>
        <p>
          We may update this Privacy Policy. The effective date above will
          change when we do. Material changes will be reflected on this page.
        </p>
      </>
    ),
  },
  {
    id: "contact",
    title: "Contact",
    content: (
      <>
        <p>
          Privacy questions:{" "}
          <a
            href="https://github.com/Jacob-Rollin/Vexis"
            rel="noopener noreferrer"
            target="_blank"
          >
            github.com/Jacob-Rollin/Vexis
          </a>
          .
        </p>
      </>
    ),
  },
];

export const LEGAL_NOTICE_SECTIONS: LegalSection[] = [
  {
    id: "about",
    title: "About this notice",
    content: (
      <>
        <p>
          This Legal Notice summarizes Vexis&apos;s copyright and product
          posture. Binding details live in the{" "}
          <a href="/terms">Terms of Service</a> and{" "}
          <a href="/privacy">Privacy Policy</a>.
        </p>
      </>
    ),
  },
  {
    id: "byo",
    title: "Bring-your-own files policy",
    content: (
      <>
        <p>
          Vexis is strictly bring-your-own files. We do not include, download,
          host, sell, or link to copyrighted ROMs, ISOs, or console BIOS files.
          Users point the launcher at software they already own. Catalog data
          is metadata only.
        </p>
      </>
    ),
  },
  {
    id: "third-party",
    title: "Third-party software",
    content: (
      <>
        <p>
          Emulators (including RetroArch and libretro cores), Parsec, and
          similar tools are separate products with their own licenses. Vexis
          may help you launch them; it does not grant rights to game content.
        </p>
      </>
    ),
  },
  {
    id: "trademarks",
    title: "Trademarks",
    content: (
      <>
        <p>
          Xbox, PlayStation, Nintendo, and other console or game marks are
          property of their respective owners. Vexis is an independent project
          and is not affiliated with, endorsed by, or sponsored by those
          companies.
        </p>
      </>
    ),
  },
  {
    id: "dmca",
    title: "Copyright complaints",
    content: (
      <>
        <p>
          If you believe material on the companion site infringes copyright,
          contact the maintainer via the{" "}
          <a
            href="https://github.com/Jacob-Rollin/Vexis"
            rel="noopener noreferrer"
            target="_blank"
          >
            GitHub repository
          </a>{" "}
          with enough detail to locate the material. Game files on a user&apos;s
          local disk are outside our hosting.
        </p>
      </>
    ),
  },
  {
    id: "policies",
    title: "Related policies",
    content: (
      <>
        <ul>
          <li>
            <a href="/terms">Terms of Service</a>
          </li>
          <li>
            <a href="/privacy">Privacy Policy</a>
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "contact",
    title: "Contact",
    content: (
      <>
        <p>
          Legal inquiries: project maintainer on{" "}
          <a
            href="https://github.com/Jacob-Rollin/Vexis"
            rel="noopener noreferrer"
            target="_blank"
          >
            GitHub
          </a>
          .
        </p>
      </>
    ),
  },
];
