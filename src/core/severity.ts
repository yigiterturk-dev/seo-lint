export type Severity = "critical" | "high" | "medium" | "low" | "info";

export const SEVERITIES: Severity[] = ["critical", "high", "medium", "low", "info"];

/** Skor ağırlıkları — 100 üzerinden bir sağlık puanı hesaplamak için ceza puanları. */
export const SEVERITY_PENALTY: Record<Severity, number> = {
  critical: 25,
  high: 12,
  medium: 5,
  low: 2,
  info: 0,
};

export const SEVERITY_RANK: Record<Severity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  info: 4,
};

/**
 * Bulgu listesinden 0-100 arası bir SEO sağlık puanı üretir.
 * Her bulgu severity'sine göre ceza puanı düşer, 100'den başlar, 0'a kadar iner.
 */
export function computeScore(severities: Severity[]): number {
  let penalty = 0;
  for (const s of severities) penalty += SEVERITY_PENALTY[s];
  const score = Math.max(0, 100 - penalty);
  return Math.round(score);
}

export function scoreGrade(score: number): string {
  if (score >= 90) return "A";
  if (score >= 75) return "B";
  if (score >= 60) return "C";
  if (score >= 40) return "D";
  return "F";
}
