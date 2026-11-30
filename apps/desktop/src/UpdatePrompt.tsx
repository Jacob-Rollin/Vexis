import { useEffect, useState } from "react";

type Phase = "hidden" | "available" | "downloading" | "ready" | "error";

export default function UpdatePrompt() {
  const [phase, setPhase] = useState<Phase>("hidden");
  const [version, setVersion] = useState<string>("");
  const [percent, setPercent] = useState(0);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    const api = window.retroConsole?.updater;
    if (!api) return;

    const offAvailable = api.onAvailable((payload) => {
      setVersion(payload.version);
      setPhase("available");
    });
    const offProgress = api.onProgress((payload) => {
      setPercent(Math.round(payload.percent));
      setPhase("downloading");
    });
    const offDownloaded = api.onDownloaded((payload) => {
      setVersion(payload.version);
      setPhase("ready");
    });
    const offError = api.onError((payload) => {
      // Keep quiet for feed/network noise unless user already saw a prompt
      setError(payload.message);
      setPhase((current) =>
        current === "hidden" || current === "available" ? current : "error",
      );
    });

    return () => {
      offAvailable();
      offProgress();
      offDownloaded();
      offError();
    };
  }, []);

  if (phase === "hidden") return null;

  const onUpdate = async () => {
    try {
      setPhase("downloading");
      await window.retroConsole?.updater?.download();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setPhase("error");
    }
  };

  const onInstall = async () => {
    await window.retroConsole?.updater?.install();
  };

  const onLater = async () => {
    await window.retroConsole?.updater?.dismiss();
    setPhase("hidden");
  };

  return (
    <div
      role="dialog"
      aria-label="App update"
      className="fixed bottom-6 right-6 z-50 w-[min(22rem,calc(100vw-2rem))] rounded-[var(--console-radius-lg)] border border-console-accent/30 bg-console-elevated/95 p-4 shadow-panel backdrop-blur-sm"
    >
      {phase === "available" && (
        <>
          <p className="font-display text-sm font-semibold text-console-text">
            Update available
          </p>
          <p className="mt-1 text-sm text-console-muted">
            Vexis {version} is ready to download.
          </p>
          <div className="mt-4 flex gap-2">
            <button type="button" className="console-cta text-sm" onClick={onUpdate}>
              Update
            </button>
            <button
              type="button"
              className="rounded-[var(--console-radius-md)] border border-white/10 px-3 py-2 font-display text-sm text-console-muted"
              onClick={onLater}
            >
              Later
            </button>
          </div>
        </>
      )}

      {phase === "downloading" && (
        <>
          <p className="font-display text-sm font-semibold text-console-text">
            Downloading update…
          </p>
          <p className="mt-1 font-mono text-xs text-console-dim">{percent}%</p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full bg-console-accent transition-[width] duration-200"
              style={{ width: `${percent}%` }}
            />
          </div>
        </>
      )}

      {phase === "ready" && (
        <>
          <p className="font-display text-sm font-semibold text-console-text">
            Update ready
          </p>
          <p className="mt-1 text-sm text-console-muted">
            Restart to install Vexis {version}.
          </p>
          <div className="mt-4 flex gap-2">
            <button type="button" className="console-cta text-sm" onClick={onInstall}>
              Restart &amp; install
            </button>
            <button
              type="button"
              className="rounded-[var(--console-radius-md)] border border-white/10 px-3 py-2 font-display text-sm text-console-muted"
              onClick={onLater}
            >
              Later
            </button>
          </div>
        </>
      )}

      {phase === "error" && (
        <>
          <p className="font-display text-sm font-semibold text-console-text">
            Update failed
          </p>
          <p className="mt-1 text-sm text-console-muted">{error}</p>
          <button
            type="button"
            className="mt-4 rounded-[var(--console-radius-md)] border border-white/10 px-3 py-2 font-display text-sm text-console-muted"
            onClick={onLater}
          >
            Dismiss
          </button>
        </>
      )}
    </div>
  );
}
