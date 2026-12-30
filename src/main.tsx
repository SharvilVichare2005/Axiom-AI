import React from "react";
import { createRoot } from "react-dom/client";
const App=React.lazy(()=>import.meta.env.MODE==="device"||location.search==="?device"?import("./device/Device"):import.meta.env.MODE==="connected"?import("./device/Connected"):import("./App"));
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/playfair-display";
import "@fontsource-variable/playfair-display/wght-italic.css";
import "./styles.css";
import "./portals.css";
import "./motion.css";
import "./horizon.css";
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <React.Suspense fallback={<div className="opening">Opening Axiom...</div>}><App /></React.Suspense>
  </React.StrictMode>,
);
