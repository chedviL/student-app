/**
 * An invite / password-reset link arrives as "#access_token=...&type=invite". The Supabase
 * client removes that part of the address as soon as it signs the person in, so it must be
 * noted before the client is created. Kept for the tab, so a refresh does not skip the
 * screen; the "view:" prefix means it is cleared on logout.
 */
const KEY = "view:choose-password";

export function notePasswordLink(hash: string = window.location.hash): void {
  if (!/(^#|&)type=(invite|recovery)(&|$)/.test(hash) || !hash.includes("access_token=")) return;
  try { sessionStorage.setItem(KEY, "1"); } catch { /* storage unavailable */ }
}

export function mustChoosePassword(): boolean {
  try { return sessionStorage.getItem(KEY) === "1"; } catch { return false; }
}

export function passwordChosen(): void {
  try { sessionStorage.removeItem(KEY); } catch { /* storage unavailable */ }
}
