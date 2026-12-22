import { HUMAN_CHECK_FAILED } from "./human-check";

/** Maps Better Auth error codes to copy. Unknown errors never echo raw server messages. */
const messages: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "That email and password don't match.",
  INVALID_USERNAME_OR_PASSWORD: "That username and password don't match.",
  EMAIL_NOT_VERIFIED: "Verify your email first. We've sent you a new code.",
  INVALID_OTP: "That code isn't right. Check it and try again.",
  OTP_EXPIRED: "That code has expired. Send a new one.",
  TOO_MANY_ATTEMPTS: "Too many wrong codes. Send a new one.",
  EMAIL_ALREADY_IN_USE: "This email is already used. Log in instead, or reset your password.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
    "This email is already used. Log in instead, or reset your password.",
  USERNAME_IS_ALREADY_TAKEN: "This username is taken.",
  USERNAME_IS_ALREADY_TAKEN_PLEASE_TRY_ANOTHER: "This username is taken.",
  INVALID_USERNAME: "This username is not available.",
  PASSWORD_TOO_SHORT: "Use at least 10 characters.",
  PASSWORD_TOO_LONG: "Use at most 128 characters.",
  INVALID_EMAIL: "Enter a valid email address.",
  INVALID_TOKEN: "This link is invalid or has expired. Request a new one.",
  INVALID_PASSWORD: "That password is incorrect.",
  SESSION_EXPIRED: "For your security, log in again before doing this.",
  BANNED_USER: "This account has been suspended.",
  HUMAN_CHECK_FAILED,
  HUMAN_CHECK_NEEDED: HUMAN_CHECK_FAILED,
  INVITE_REQUIRED: "Refract is in closed beta. You need an invite to create an account.",
};

export function authErrorMessage(error: { code?: string; status?: number }): string {
  if (error.status === 429) return "Too many attempts. Wait a minute and try again.";
  return (error.code && messages[error.code]) || "Something went wrong. Please try again.";
}
