/**
 * ============================================================================
 * SMART BUY STORE — GOOGLE APPS SCRIPT API CONFIGURATION
 * ============================================================================
 *
 * STEP 1: Deploy Code.gs as a Google Apps Script Web App.
 * STEP 2: Copy the Web App URL (ends with /exec), for example:
 *         "https://script.google.com/macros/s/AKfycbx.../exec"
 * STEP 3: Paste it into APPS_SCRIPT_URL below (or set VITE_APPS_SCRIPT_URL
 *         in your environment secrets).
 * ============================================================================
 */

export const API_CONFIG = {
  // Deployed Google Apps Script Web App URL (used automatically for all visitors):
  APPS_SCRIPT_URL:
    (import.meta.env.VITE_APPS_SCRIPT_URL as string | undefined)?.trim() ||
    'https://script.google.com/macros/s/AKfycbyYunUJHw_ZlvVdKnskLWcWzX1FUAJ2hngMPbcooz5pRaL60X7jfXFpbOjwK7z1myNr/exec',

  // Request timeout in milliseconds
  REQUEST_TIMEOUT_MS: 30000,
};

const SAVED_API_URL_KEY = 'smartbuy_apps_script_url';

export function isValidAppsScriptUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && parsed.hostname.endsWith('google.com');
  } catch {
    return false;
  }
}

export function getSavedBrowserApiUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (window.localStorage.getItem(SAVED_API_URL_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function saveBrowserApiUrl(url: string): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = url.trim();
    if (trimmed) {
      window.localStorage.setItem(SAVED_API_URL_KEY, trimmed);
    } else {
      window.localStorage.removeItem(SAVED_API_URL_KEY);
    }
  } catch {
    // Ignore storage quota/privacy restrictions
  }
}

export function resolveApiUrl(overrideUrl?: string): string {
  const candidate = (
    API_CONFIG.APPS_SCRIPT_URL ||
    overrideUrl ||
    getSavedBrowserApiUrl()
  ).trim();
  return candidate;
}
