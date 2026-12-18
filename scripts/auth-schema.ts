/**
 * Mirror of the schema-relevant parts of src/server/auth.ts for the Better Auth CLI, which can't
 * load server-only modules. Regenerate after changing auth plugins or user fields:
 *   npm run auth:schema
 */
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin, twoFactor, username } from "better-auth/plugins";

export const auth = betterAuth({
  database: drizzleAdapter({} as never, { provider: "pg" }),
  emailAndPassword: { enabled: true },
  user: { additionalFields: { plan: { type: "string", defaultValue: "free", input: false } } },
  rateLimit: { enabled: true, storage: "database" },
  plugins: [username(), admin(), twoFactor()],
});
