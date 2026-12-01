import type { Finding } from "../core/finding.js";
import { L } from "../core/i18n.js";

/**
 * PageSpeed Insights v5 entegrasyonu (mobil + masaüstü).
 * Kaynak ÜCRETSİZ: env `PSI_API_KEY` varsa yüksek kota; yoksa anonim düşük kota.
 * Tek deneme 45s + bütçe dahilinde 1 retry. ASLA throw etmez, yoksa graceful degrade.
 */

const PSI_URL = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed";
const ATTEMPT_TIMEOUT_MS = 45_000;
const TOTAL_BUDGET_MS = 52_000;
const RETRY_BACKOFF_MS = 1_500;
const MIN_RETRY_MS = 12_000;

export type CwvRating = "good" | "needs-improvement" | "poor" | null;

export interface CwvMetric {
  value: number | null;
  unit: string;
  rating: CwvRating;
}

export interface PsiResult {
  available: boolean;
  reason?: string;
  url?: string;
  strategy?: "mobile" | "desktop";
  /** 0-100 Lighthouse lab performans skoru. */
  performanceScore?: number | null;
  /** CrUX 28-gün saha metrikleri (varsa). */
  field?: { lcp: CwvMetric; inp: CwvMetric; cls: CwvMetric } | null;
  /** Lighthouse lab metrikleri (opportunity/diagnostics özet). */
  lab?: { lcp: number | null; cls: number | null; tbt: number | null; fcp: number | null; si: number | null };
}

export interface PsiOutcome {
  keyUsed: boolean;
  mobile: PsiResult;
  desktop: PsiResult;
}

export function ratingFromCategory(cat?: string): CwvRating {
  if (cat === "FAST") return "good";
  if (cat === "AVERAGE") return "needs-improvement";
  if (cat === "SLOW") return "poor";
  return null;
}

/** PSI v5 JSON gövdesini PsiResult'a çevirir (saf, I/O yok — test edilebilir). */
export function psiFromJson(json: any, url: string, strategy: "mobile" | "desktop"): PsiResult {
  const cat = json?.lighthouseResult?.categories?.performance?.score;
  const performanceScore = typeof cat === "number" ? Math.round(cat * 100) : null;

  const audits = json?.lighthouseResult?.audits ?? {};
  const num = (k: string): number | null => {
    const v = audits[k]?.numericValue;
    return typeof v === "number" ? v : null;
  };
  const lab = {
    lcp: num("largest-contentful-paint"),
    cls: num("cumulative-layout-shift"),
    tbt: num("total-blocking-time"),
    fcp: num("first-contentful-paint"),
    si: num("speed-index"),
  };

  const m = json?.loadingExperience?.metrics;
  let field: PsiResult["field"] = null;
  if (m) {
    const lcpM = m.LARGEST_CONTENTFUL_PAINT_MS;
    const inpM = m.INTERACTION_TO_NEXT_PAINT ?? m.EXPERIMENTAL_INTERACTION_TO_NEXT_PAINT;
    const clsM = m.CUMULATIVE_LAYOUT_SHIFT_SCORE;
    field = {
      lcp: { value: lcpM ? lcpM.percentile / 1000 : null, unit: "s", rating: ratingFromCategory(lcpM?.category) },
      inp: { value: inpM ? inpM.percentile : null, unit: "ms", rating: ratingFromCategory(inpM?.category) },
      cls: { value: clsM ? clsM.percentile / 100 : null, unit: "", rating: ratingFromCategory(clsM?.category) },
    };
  }
  return { available: true, url, strategy, performanceScore, field, lab };
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function collectOne(
  url: string,
  apiKey: string | undefined,
  strategy: "mobile" | "desktop",
): Promise<PsiResult> {
  const params = new URLSearchParams({ url, strategy, category: "performance" });
  if (apiKey) params.set("key", apiKey);
  const startedAt = Date.now();
  let lastReason = "PSI çağrısı başarısız: bilinmeyen hata";

  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) {
      const remaining = TOTAL_BUDGET_MS - (Date.now() - startedAt);
      if (remaining < MIN_RETRY_MS) break;
      await sleep(RETRY_BACKOFF_MS);
    }
    const attemptTimeout = Math.min(ATTEMPT_TIMEOUT_MS, TOTAL_BUDGET_MS - (Date.now() - startedAt));
    if (attemptTimeout <= 0) break;
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), attemptTimeout);
    try {
      const res = await fetch(`${PSI_URL}?${params.toString()}`, { signal: ac.signal });
      if (!res.ok) {
        return {
          available: false,
          strategy,
          reason: `PSI ${res.status}${res.status === 429 ? L(" (kota — PSI_API_KEY ekleyin)", " (quota — add PSI_API_KEY)") : ""}`,
        };
      }
      const json = await res.json().catch(() => ({}));
      return psiFromJson(json, url, strategy);
    } catch (err: any) {
      lastReason = `PSI çağrısı başarısız: ${String(err?.message || err).slice(0, 140)}`;
    } finally {
      clearTimeout(t);
    }
  }
  return { available: false, strategy, reason: lastReason };
}

/** Anahtar sayfa için PSI'yı mobil + masaüstü çeker. Sıralı (kotaya nazik). */
export async function collectPsi(url: string, apiKey?: string): Promise<PsiOutcome> {
  const mobile = await collectOne(url, apiKey, "mobile");
  const desktop = await collectOne(url, apiKey, "desktop");
  return { keyUsed: !!apiKey, mobile, desktop };
}

function sevForScore(score: number | null): Finding["severity"] {
  if (score == null) return "info";
  if (score < 50) return "high";
  if (score < 90) return "medium";
  return "info";
}

/** PSI sonucunu bulgulara çevirir (Performans + Mobil kovaları). */
export function psiFindings(out: PsiOutcome): Finding[] {
  const findings: Finding[] = [];
  const both = [out.mobile, out.desktop] as const;

  if (!out.mobile.available && !out.desktop.available) {
    findings.push({
      id: "deep/psi/unavailable",
      title: L("PageSpeed Insights verisi alınamadı", "PageSpeed Insights data unavailable"),
      category: "Performance",
      severity: "info",
      evidence: L(`Mobil: ${out.mobile.reason ?? "?"} · Masaüstü: ${out.desktop.reason ?? "?"}`, `Mobile: ${out.mobile.reason ?? "?"} · Desktop: ${out.desktop.reason ?? "?"}`),
      remediation:
        L("PSI_API_KEY ortam değişkeni ekleyin (ücretsiz Google Cloud anahtarı) veya kota sıfırlanınca tekrar çalıştırın. Skorlama bu alanı graceful atladı — uydurma değer YOK.", "Set the PSI_API_KEY environment variable (free Google Cloud key) or rerun after the quota resets. Scoring skipped this area; no values were invented."),
    });
    return findings;
  }

  for (const r of both) {
    if (!r.available) continue;
    const strat = r.strategy === "mobile" ? "Mobil" : "Masaüstü";
    const id = r.strategy === "mobile" ? "deep/psi/mobile" : "deep/psi/desktop";
    const score = r.performanceScore ?? null;
    const labLcp = r.lab?.lcp != null ? Math.round(r.lab.lcp) : null;
    const labCls = r.lab?.cls != null ? Number(r.lab.cls.toFixed(3)) : null;
    const labTbt = r.lab?.tbt != null ? Math.round(r.lab.tbt) : null;
    const fieldTxt = r.field
      ? L(`Saha (CrUX 28g): LCP ${r.field.lcp.value ?? "?"}${r.field.lcp.unit} (${r.field.lcp.rating ?? "veri yok"}) · INP ${r.field.inp.value ?? "?"}${r.field.inp.unit} (${r.field.inp.rating ?? "veri yok"}) · CLS ${r.field.cls.value ?? "?"} (${r.field.cls.rating ?? "veri yok"})`, `Field (CrUX 28d): LCP ${r.field.lcp.value ?? "?"}${r.field.lcp.unit} (${r.field.lcp.rating ?? "no data"}) · INP ${r.field.inp.value ?? "?"}${r.field.inp.unit} (${r.field.inp.rating ?? "no data"}) · CLS ${r.field.cls.value ?? "?"} (${r.field.cls.rating ?? "no data"})`)
      : L("Saha (CrUX) verisi yok — bu URL için yeterli gerçek kullanıcı trafiği yok.", "No field (CrUX) data; not enough real-user traffic for this URL.");
    findings.push({
      id,
      title: L(`PSI ${strat}: Performans ${score ?? "?"}/100${labLcp != null ? ` · LCP ${labLcp}ms` : ""}${labCls != null ? ` · CLS ${labCls}` : ""}`, `PSI ${strat}: Performance ${score ?? "?"}/100${labLcp != null ? ` · LCP ${labLcp}ms` : ""}${labCls != null ? ` · CLS ${labCls}` : ""}`),
      category: "Performance",
      severity: sevForScore(score),
      evidence: L(`Lighthouse lab (${strat}): Perf ${score}/100 · LCP ${labLcp ?? "?"}ms (hedef <2500) · CLS ${labCls ?? "?"} (hedef <0.1) · TBT ${labTbt ?? "?"}ms (hedef <200)\n${fieldTxt}`, `Lighthouse lab (${strat}): Perf ${score}/100 · LCP ${labLcp ?? "?"}ms (target <2500) · CLS ${labCls ?? "?"} (target <0.1) · TBT ${labTbt ?? "?"}ms (target <200)\n${fieldTxt}`),
      remediation:
        L("LCP için ana görseli preload edin ve sunucu yanıtını hızlandırın; CLS için görsel/embed boyutlarını rezerve edin; TBT/INP için ana-thread JS'i bölün ve 3. parti scriptleri erteleyin.", "For LCP preload the hero image and speed up the server response; for CLS reserve image/embed dimensions; for TBT/INP split main-thread JS and defer third-party scripts."),
    });
  }
  return findings;
}
