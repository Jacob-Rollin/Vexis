import { defineApp } from "convex/server";
import auth from "@convex-dev/auth/convex.config.js";
import authPassword from "@convex-dev/auth/components/password/convex.config.js";
import authUsername from "@convex-dev/auth/components/username/convex.config.js";

/**
 * Vexis Convex app — Phase 1 Auth (username + password).
 * Email recovery (Resend) is a later phase so dogfood does not block on DNS.
 */
const app = defineApp();
app.use(auth);
app.use(authPassword);
app.use(authUsername);

export default app;
