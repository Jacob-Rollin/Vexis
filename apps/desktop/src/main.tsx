import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import ConvexProviders from "./lib/ConvexProviders";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ConvexProviders>
      <App />
    </ConvexProviders>
  </React.StrictMode>,
);
