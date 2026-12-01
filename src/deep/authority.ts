import type { BacklinkResult } from "./backlinks.js";

export interface AuthorityReport {
  mode: "lite";
  source: BacklinkResult["source"];
  capturedUrls: number | null;
  visibilityBand: "unknown" | "low" | "growing" | "established";
  caveat: string;
  recommendations: string[];
}

export interface AuthoritySnapshot {
  at: string;
  backlinks: BacklinkResult;
}

export interface AuthorityChange {
  previous: number | null;
  current: number | null;
  delta: number | null;
  direction: "gained" | "lost" | "stable" | "unknown";
  observedAt: string;
}

export function authorityReportFor(backlinks: BacklinkResult): AuthorityReport {
  const captured = backlinks.capturedUrls;
  const visibilityBand = captured === null ? "unknown" : captured >= 500 ? "established" : captured >= 100 ? "growing" : "low";
  return {
    mode: "lite", source: backlinks.source, capturedUrls: captured, visibilityBand,
    caveat: "Common Crawl captured URL sayısı backlink veya referring-domain sayısı değildir; gerçek authority için paid backlink sağlayıcısı gerekir.",
    recommendations: captured === null
      ? ["Ahrefs/Semrush/Moz gibi gerçek referring-domain verisi sağlayan bir provider bağlayın."]
      : ["Common Crawl proxy’sini trend olarak izleyin.", "Gerçek referring domain, anchor ve toksik link analizi için paid provider bağlayın.", "Nitelikli dijital PR ve sektör ortaklıklarıyla authority artırın."],
  };
}

export function authorityChangesFor(snapshots: AuthoritySnapshot[]): AuthorityChange[] {
  const ordered = snapshots.sort((a, b) => a.at.localeCompare(b.at));
  if (ordered.length < 2) return [];
  const previous = ordered[ordered.length - 2].backlinks.capturedUrls;
  const current = ordered[ordered.length - 1].backlinks.capturedUrls;
  const delta = previous !== null && current !== null ? current - previous : null;
  return [{ previous, current, delta, direction: delta === null ? "unknown" : delta > 0 ? "gained" : delta < 0 ? "lost" : "stable", observedAt: ordered[ordered.length - 1].at }];
}
