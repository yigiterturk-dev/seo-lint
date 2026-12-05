import type { CrawledPage } from "./types.js";

/** Google'ın dizine alacağı sayfa mı: 2xx, noindex yok, canonical yok ya da kendisi. Sayfalar arası kıyas kuralları yalnız bunları sayar. */
export function isIndexable(p: CrawledPage): boolean {
  if (!p.ok) return false;
  const meta = p.root.querySelector('meta[name="robots"]')?.getAttribute("content") ?? "";
  if (/noindex/i.test(meta) || /noindex/i.test(p.headers["x-robots-tag"] ?? "")) return false;
  return !p.canonical || p.canonical === p.url || p.canonical === p.finalUrl;
}
