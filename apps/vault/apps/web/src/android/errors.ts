// ---------- why a request from the Android app failed ----------
export class SignedOutError extends Error {}
/** The server could not be reached (no connection, server down, or no answer in time). */
export class OfflineError extends Error {}
