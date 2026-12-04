import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HydroWorkspace } from "./hydro/HydroWorkspace";
import "./hydro/hydro.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <HydroWorkspace />
  </StrictMode>,
);
