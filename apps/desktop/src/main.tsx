import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import ConvexProviders from "./lib/ConvexProviders";
import { installRendererSoftFail } from "./lib/rendererSoftFail";
import "./index.css";

// Before Convex bootstrap — soft-fail API mismatches + write fail log.
installRendererSoftFail();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ConvexProviders>
      <App />
    </ConvexProviders>
  </React.StrictMode>,
);
