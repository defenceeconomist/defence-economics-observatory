/** @fileoverview Browser entry point for the action-monitoring report. */

import { createMonitoringReport } from "./monitoring/app.js";

createMonitoringReport().initialise();
