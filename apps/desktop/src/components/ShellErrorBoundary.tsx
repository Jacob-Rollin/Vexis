import { Component, type ErrorInfo, type ReactNode } from "react";
import { reportRendererFail } from "../lib/rendererSoftFail";

type Props = {
  children: ReactNode;
};

type State = {
  error: Error | null;
};

/**
 * Last-resort recovery when a render throw would otherwise empty #root
 * against BrowserWindow #09090b (pure black / unusable). Thrash hangs are
 * fixed separately — this only catches true React crashes.
 *
 * Must wrap ConvexSessionBootstrap so Convex query throws cannot unmount
 * UpdatePrompt (sibling of `<main>` in App). Writes durable fail log.
 */
export default class ShellErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("[shell] render crash", error, info.componentStack);
    reportRendererFail(
      "ShellErrorBoundary",
      `${error.message}\n${info.componentStack || ""}`,
      "renderer",
    );
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 bg-[#09090b] px-8 text-center">
        <p className="font-display text-lg text-console-text">
          Something went wrong
        </p>
        <p className="max-w-md font-mono text-xs text-console-muted">
          {this.state.error.message || "Shell render failed"}
        </p>
        <button
          type="button"
          className="console-cta"
          onClick={() => this.setState({ error: null })}
        >
          Try again
        </button>
      </div>
    );
  }
}
