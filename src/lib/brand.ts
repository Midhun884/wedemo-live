/**
 * Proprietary and confidential — © 2026 JEZT Technologies.
 * Do not copy, modify or redistribute without permission.
 */

/** Public-asset URLs for the JEZT Technologies logo, base-path aware for GitHub Pages. */
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** Full lockup: robot icon + JEZT wordmark + TECHNOLOGIES. */
export const BRAND_LOGO_SRC = `${BASE_PATH}/jezt-logo.png`;

/** Compact lockup: robot icon + JEZT wordmark, used inside the live stream and mobile bar. */
export const BRAND_LOGO_COMPACT_SRC = `${BASE_PATH}/jezt-logo-compact.png`;

/** Robot icon only. */
export const BRAND_ICON_SRC = `${BASE_PATH}/jezt-icon.png`;
