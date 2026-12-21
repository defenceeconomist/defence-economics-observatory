/**
 * @fileoverview Browser entry point for the theory-of-change dashboard.
 * Initializes the application after the dashboard document is ready.
 */

import { initialiseDashboard } from "./dashboard/app.js";

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initialiseDashboard, { once: true });
} else {
  initialiseDashboard();
}
