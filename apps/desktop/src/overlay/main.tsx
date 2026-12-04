import React from "react";
import ReactDOM from "react-dom/client";
import GameOverlayApp from "./GameOverlayApp";
import ConvexProviders from "../lib/ConvexProviders";
import "../index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ConvexProviders>
      <GameOverlayApp />
    </ConvexProviders>
  </React.StrictMode>,
);
