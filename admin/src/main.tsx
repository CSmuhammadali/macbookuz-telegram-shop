import "@fontsource-variable/inter";
import "./styles/app.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App, createQueryClient } from "./app/App";
import { createRouter } from "./app/router";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App client={createQueryClient()} createRouter={createRouter} />
  </StrictMode>,
);
