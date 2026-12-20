import { emailOTPClient, twoFactorClient, usernameClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

// The login form sends people to /two-factor itself, so it can keep their destination.
export const authClient = createAuthClient({
  plugins: [usernameClient(), twoFactorClient(), emailOTPClient()],
});
