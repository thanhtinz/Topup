export const SESSION_COOKIE_NAME = "bnttopup_session";
export const TWOFA_COOKIE = "bnttopup_2fa_pending";
export const RECOVERY_FLASH_COOKIE = "bnttopup_recovery_flash";
export { makeSessionToken, verifySession } from "./crypto";
