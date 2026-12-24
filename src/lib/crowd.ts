/**
 * Proprietary and confidential — © 2026 JEZT Technologies.
 * Do not copy, modify or redistribute without permission.
 */

export const CROWD_DEFAULT_LIMIT = 3;
export const CROWD_MIN_LIMIT = 1;
export const CROWD_MAX_LIMIT = 50;

/** The crowd heat map only appears once more people than this are in frame. */
export const CROWD_HEAT_MIN_PEOPLE = 2;

export const CROWD_PRESETS: readonly number[] = [3, 5, 10, 20];

/** Keep the crowd limit a whole number inside the supported range. */
export function clampCrowdLimit(value: number): number {
  if (!Number.isFinite(value)) return CROWD_DEFAULT_LIMIT;
  return Math.max(
    CROWD_MIN_LIMIT,
    Math.min(CROWD_MAX_LIMIT, Math.round(value)),
  );
}

/** Alert text shown when more people than the limit are in frame. */
export function crowdAlertText(count: number, limit: number): string {
  return `Crowd alert · ${count} ${count === 1 ? "person" : "people"} in frame · Limit ${limit}`;
}
