/**
 * Proprietary and confidential — © 2026 JEZT Technologies.
 * Do not copy, modify or redistribute without permission.
 */

export type SeatRuleMode = "occupied" | "empty";

export function formatSeconds(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes}m ${String(remainder).padStart(2, "0")}s`;
}
