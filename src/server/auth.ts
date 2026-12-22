import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { emailOTP, twoFactor, username } from "better-auth/plugins";
import { USERNAME_MAX, USERNAME_MIN, usernameSchema } from "@/lib/validation/username";
import { db } from "@/db";
import { env } from "@/lib/env";
import { sendEmail } from "./email";
import { deleteFirebaseMirror, firebaseConfigured, sendResetViaFirebase } from "./firebase-mailer";
import { deleteApplicationFiles } from "./applications";
import { deleteMedia, mediaKeysOf } from "./media";
import { deleteShareImages } from "./share-image";
import { createProfileForUser, isExtraPageSlug } from "./profiles";
import { authEmails } from "./auth-emails";
import { inClosedBeta } from "@/config/early-access";
import {
  HEARD_FROM_HEADER,
  HUMAN_CHECK_FAILED,
  HUMAN_CHECK_NEEDED,
  HUMAN_TOKEN_HEADER,
  type HumanAction,
} from "@/lib/human-check";
import { saveHeardFrom } from "./heard-from";
import { loginFailed, loginNeedsCheck, loginWorked } from "./login-guard";
import { isHuman } from "./turnstile";
import { consumeInvite, INVITE_COOKIE } from "./invites";
import { APIError, createAuthMiddleware, isAPIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { user as userTable } from "@/db/schema";

/** Resend (our own templates) wins once configured; Firebase is the interim carrier. */
const viaFirebase = () => !env().RESEND_API_KEY && firebaseConfigured();

/** Throws unless the request carries a solved check. "Needed" tells the form to show one. */
async function requireHuman(headers: Headers | undefined, action: HumanAction) {
  const token = headers?.get(HUMAN_TOKEN_HEADER);
  if (await isHuman(token, action, headers?.get("cf-connecting-ip"))) return;
  throw new APIError("BAD_REQUEST", {
    code: token || action === "signup" ? "HUMAN_CHECK_FAILED" : HUMAN_CHECK_NEEDED,
    message: HUMAN_CHECK_FAILED,
  });
}

/** What someone typed to log in, for the two password routes. Null on every other route. */
function loginName(path: string, body: unknown): string | null {
  const b = body as { email?: unknown; username?: unknown } | undefined;
  const name =
    path === "/sign-in/email" ? b?.email : path === "/sign-in/username" ? b?.username : null;
  return typeof name === "string" && name ? name.slice(0, 320) : null;
}

const WRONG_LOGIN = new Set(["INVALID_EMAIL_OR_PASSWORD", "INVALID_USERNAME_OR_PASSWORD"]);

function createAuth() {
  const e = env();
  const socialProviders = {
    ...(e.DISCORD_CLIENT_ID && e.DISCORD_CLIENT_SECRET
      ? { discord: { clientId: e.DISCORD_CLIENT_ID, clientSecret: e.DISCORD_CLIENT_SECRET } }
      : {}),
    ...(e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET
      ? { google: { clientId: e.GOOGLE_CLIENT_ID, clientSecret: e.GOOGLE_CLIENT_SECRET } }
      : {}),
  };

  return betterAuth({
    appName: "Refract",
    baseURL: e.NEXT_PUBLIC_APP_URL,
    secret: e.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db(), { provider: "pg" }),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 60 * 60,
      sendResetPassword: async ({ user, url }) =>
        viaFirebase()
          ? sendResetViaFirebase(user.email, url)
          : sendEmail({ to: user.email, ...authEmails.reset(url) }),
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      expiresIn: 60 * 60 * 24,
      // Sent as a 6-digit code by the emailOTP plugin below.
    },
    socialProviders,
    // With email verification on, Better Auth answers a sign-up with a taken email as if it
    // worked. Refract says so plainly instead, so people know to log in.
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        // The code plugin is only for verifying an email; signing in or resetting with it isn't
        // offered (it would skip passwords and two-factor).
        const otpRoute = ctx.path.startsWith("/email-otp/") || ctx.path.endsWith("/email-otp");
        const allowed =
          ctx.path === "/email-otp/verify-email" ||
          (ctx.path === "/email-otp/send-verification-otp" &&
            (ctx.body as { type?: unknown })?.type === "email-verification");
        if (otpRoute && !allowed) throw new APIError("NOT_FOUND");
        // These two send an email to whatever address they're given. Staff sending a reset link
        // from the console, and codes sent by signing up or in, don't come through here.
        if (ctx.request && ctx.path === "/request-password-reset")
          await requireHuman(ctx.headers, "reset");
        if (
          ctx.request &&
          (ctx.path === "/email-otp/send-verification-otp" ||
            ctx.path === "/send-verification-email")
        )
          await requireHuman(ctx.headers, "code");
        const name = loginName(ctx.path, ctx.body);
        if (name && (await loginNeedsCheck(name, ctx.headers?.get("cf-connecting-ip") ?? null)))
          await requireHuman(ctx.headers, "login");
        if (ctx.path !== "/sign-up/email") return;
        // First, so bots can't use sign-up to find out which emails have an account.
        await requireHuman(ctx.headers, "signup");
        // Usernames: the plan's length (a new account is on the free plan). Checked here, not in
        // the username plugin, which also runs on sign-in and would lock out longer older names.
        const { lengthProblem } = await import("./usernames");
        const tooLong = lengthProblem(String((ctx.body as { username?: unknown })?.username ?? ""));
        if (tooLong)
          throw new APIError("BAD_REQUEST", { code: "USERNAME_TOO_LONG", message: tooLong });
        const email = String((ctx.body as { email?: unknown })?.email ?? "").toLowerCase();
        if (!email) return;
        const [taken] = await db()
          .select({ id: userTable.id })
          .from(userTable)
          .where(eq(userTable.email, email))
          .limit(1);
        if (taken)
          throw new APIError("UNPROCESSABLE_ENTITY", {
            code: "EMAIL_ALREADY_IN_USE",
            message: "This email is already used by another account.",
          });
      }),
      after: createAuthMiddleware(async (ctx) => {
        const name = loginName(ctx.path, ctx.body);
        if (!name) return;
        const res = ctx.context.returned;
        if (!isAPIError(res)) await loginWorked(name);
        else if (WRONG_LOGIN.has(String(res.body?.code)))
          await loginFailed(name, ctx.headers?.get("cf-connecting-ip") ?? null);
      }),
    },
    databaseHooks: {
      session: {
        delete: {
          // Sign-out, "sign out other devices" and password resets: end live chats too.
          after: async (session) => {
            const { disconnect } = await import("./realtime");
            await disconnect(session.userId);
          },
        },
      },
      user: {
        create: {
          // Closed beta: a new account needs an invite code, carried in a cookie set by /invite so
          // OAuth sign-ups are covered too. Staff creating accounts in the console skip it.
          before: async (_user, ctx) => {
            if (!inClosedBeta() || ctx?.path?.startsWith("/admin/")) return;
            if (!(await consumeInvite(ctx?.getCookie(INVITE_COOKIE)))) {
              // Not 403: sign-up hides 403s behind a fake success, and this person should be told.
              throw new APIError("BAD_REQUEST", {
                code: "INVITE_REQUIRED",
                message: "Refract is in closed beta. You need an invite to create an account.",
              });
            }
          },
          // Email sign-ups pick a username up front; OAuth users choose one in /onboarding.
          after: async (user, ctx) => {
            if (ctx?.path === "/sign-up/email")
              await saveHeardFrom(user.id, ctx.headers?.get(HEARD_FROM_HEADER));
            const username = (user as { username?: string | null }).username;
            if (username) {
              await createProfileForUser({ userId: user.id, username, displayName: username });
              // The rules already refused bad usernames; the AI looks for what they missed.
              const { aiFix, later } = await import("./automod");
              later(() => aiFix({ userId: user.id }, "reset_username", username));
            }
          },
        },
      },
    },
    account: {
      accountLinking: {
        enabled: true,
        // Only providers that prove the email address. Discord also hands out addresses nobody has
        // confirmed; trusting it would let a stranger's Discord account sign in as whoever owns
        // that address here. Untrusted providers still join when they say the email is verified.
        trustedProviders: ["google"],
        // Linking from Settings is done by someone already signed in, and their Discord email is
        // rarely the one they use here. Sign-in still only joins accounts with the same email.
        allowDifferentEmails: true,
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
      // No cookie cache: revoked sessions (password reset, "sign out other devices") must end immediately.
    },
    user: {
      deleteUser: {
        enabled: true,
        // Media lives outside Postgres, so the cascade can't reach it.
        beforeDelete: async (user) => {
          // Stop billing first: Polar would keep charging a card for an account that's gone.
          const { revokeAll } = await import("./billing");
          await revokeAll(user.id);
          await Promise.all((await mediaKeysOf(user.id)).map(deleteMedia));
          await deleteApplicationFiles(user.id);
          await deleteShareImages(user.id).catch(() => undefined);
          await deleteFirebaseMirror(user.email);
          const { releaseReports } = await import("./moderation");
          await releaseReports(user.id);
        },
      },
      // Roles and bans are Refract's own (server/admin.ts, server/enforcement.ts). A banned person
      // can still sign in: they see the moderation notice with the reasons and can appeal.
      additionalFields: {
        plan: { type: "string", defaultValue: "free", input: false },
        role: { type: "string", required: false, input: false },
        banned: { type: "boolean", required: false, defaultValue: false, input: false },
        banReason: { type: "string", required: false, input: false },
        banExpires: { type: "date", required: false, input: false },
      },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      customRules: {
        // From the third wrong password on, server/login-guard.ts also asks for a bot check, and
        // that extra round trip counts here too.
        "/sign-in/*": { window: 60, max: 8 },
        "/sign-up/*": { window: 60, max: 3 },
        "/request-password-reset": { window: 300, max: 3 },
        "/send-verification-email": { window: 300, max: 3 },
        "/email-otp/send-verification-otp": { window: 300, max: 3 },
        "/email-otp/verify-email": { window: 60, max: 5 },
        // Six-digit codes: few tries per minute, on top of the plugin's own lockout.
        "/two-factor/*": { window: 60, max: 5 },
      },
    },
    advanced: {
      useSecureCookies: e.NODE_ENV === "production",
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
    },
    plugins: [
      username({
        // Renames go through Settings (cooldown, plan length, the page's address); a direct call to
        // the update-user endpoint must not skip all that. Picking the first one is still allowed.
        immutableUsername: true,
        minUsernameLength: USERNAME_MIN,
        maxUsernameLength: USERNAME_MAX,
        // Extra pages share the username namespace: their addresses can't be taken as usernames.
        usernameValidator: async (value) =>
          usernameSchema.safeParse(value).success && !(await isExtraPageSlug(value)),
      }),
      // Authenticator-app codes for password sign-ins; Google and Discord use their own.
      twoFactor({
        issuer: "Refract",
        backupCodeOptions: { amount: 10, length: 10 },
      }),
      // Email verification by a 6-digit code instead of a link (sign-up and unverified sign-ins).
      emailOTP({
        overrideDefaultEmailVerification: true,
        otpLength: 6,
        expiresIn: 15 * 60,
        allowedAttempts: 5,
        storeOTP: "hashed",
        sendVerificationOTP: async ({ email, otp, type }) => {
          if (type !== "email-verification") return;
          await sendEmail({ to: email, ...authEmails.code(otp) });
        },
      }),
      nextCookies(),
    ],
  });
}

let instance: ReturnType<typeof createAuth> | undefined;

export function auth() {
  return (instance ??= createAuth());
}

/** Static instance for the Better Auth CLI schema generator. */
export type Auth = ReturnType<typeof createAuth>;
