import type { Finding } from "../core/finding.js";
import type { Severity } from "../core/severity.js";
import { scoreGrade } from "../core/severity.js";

/**
 * Seobility-tarzı kategori kovaları. Motorun 11 iç `Category`'si bu 9 müşteri-yönlü
 * kovaya eşlenir; her kovaya bir 0-100 skor + halka verilir (rapordaki kategori halkaları).
 */
export type Bucket =
  | "Meta"
  | "Yapı"
  | "İçerik"
  | "Teknik"
  | "Sunucu"
  | "Linkler"
  | "Mobil"
  | "Performans"
  | "GEO";

export const BUCKETS: Bucket[] = [
  "Meta",
  "Yapı",
  "İçerik",
  "Teknik",
  "Sunucu",
  "Linkler",
  "Mobil",
  "Performans",
  "GEO",
];

/** Kovaların İngilizce etiketleri (rapor TR/EN toggle için). */
export const BUCKET_LABEL_EN: Record<Bucket, string> = {
  Meta: "Meta",
  Yapı: "Structure",
  İçerik: "Content",
  Teknik: "Technical",
  Sunucu: "Server",
  Linkler: "Links",
  Mobil: "Mobile",
  Performans: "Performance",
  GEO: "GEO / AI Search",
};

/**
 * ID-öneki → kova eşlemesi. En uzun-önek-önce eşleşir; burada yakalanmayan
 * bulgular `bucketByCategory` ile ikinci tur eşlenir. Saf/deterministik.
 */
const ID_PREFIX_BUCKET: Array<[string, Bucket]> = [
  // Meta — title, description, canonical, robots-meta, sosyal
  ["live/title-meta", "Meta"],
  ["live/social", "Meta"],
  ["live/indexability/noindex", "Meta"],
  ["live/indexability/no-canonical", "Meta"],
  ["live/indexability/relative-canonical", "Meta"],
  ["static/next-metadata", "Meta"],
  ["static/lang-canonical/no-canonical", "Meta"],

  // Yapı — başlık hiyerarşisi, şema, hreflang, dil beyanı, a11y/semantik
  ["live/headings", "Yapı"],
  ["crawl/h1", "Yapı"],
  ["live/structured-data", "Yapı"],
  ["crawl/structured-data", "Yapı"],
  ["live/hreflang", "Yapı"],
  ["crawl/hreflang-matrix", "Yapı"],
  ["live/indexability/no-lang", "Yapı"],
  ["static/lang-canonical/no-lang", "Yapı"],
  ["static/lang-canonical/hardcoded-lang", "Yapı"],
  ["live/a11y", "Yapı"],
  ["static/a11y", "Yapı"],

  // İçerik — ince içerik, yinelenen içerik, alt metin (içerik sinyali)
  ["crawl/thin-content", "İçerik"],
  ["crawl/duplicate-title", "İçerik"],
  ["crawl/duplicate-description", "İçerik"],
  ["live/images/no-alt", "İçerik"],
  ["static/img-alt", "İçerik"],

  // Teknik — robots, sitemap, https, redirect, orphan, canonical çatışması, favicon
  ["live/crawl/no-https", "Teknik"],
  ["live/crawl", "Teknik"],
  ["static/sitemap-robots", "Teknik"],
  ["crawl/sitemap-coverage", "Teknik"],
  ["crawl/orphan-pages", "Teknik"],
  ["crawl/redirect-chains", "Teknik"],
  ["crawl/canonical-conflicts", "Teknik"],
  ["live/indexability/no-favicon", "Teknik"],

  // Sunucu — güvenlik başlıkları, sıkıştırma, cache, yanıt süresi (deep/server + compression)
  ["deep/server", "Sunucu"],
  ["live/performance/no-compression", "Sunucu"],

  // Linkler — iç/dış link, kırık link
  ["live/links", "Linkler"],
  ["crawl/broken-links", "Linkler"],

  // Mobil — viewport, mobil CWV
  ["live/indexability/no-viewport", "Mobil"],
  ["deep/psi/mobile", "Mobil"],

  // Performans — HTML boyutu, blocking script, CWV, görsel optimizasyon
  ["live/performance", "Performans"],
  ["crawl/perf", "Performans"],
  ["crawl/cwv", "Performans"],
  ["crawl/images", "Performans"],
  ["live/images/no-dimensions", "Performans"],
  ["deep/psi", "Performans"],

  // GEO — llms.txt, AI-crawler, citability
  ["crawl/geo", "GEO"],
  ["deep/geo", "GEO"],
];

const CATEGORY_BUCKET: Record<string, Bucket> = {
  "On-Page": "Meta",
  Social: "Meta",
  Indexability: "Teknik",
  Crawlability: "Teknik",
  "Structured Data": "Yapı",
  Internationalization: "Yapı",
  "Erişilebilirlik": "Yapı",
  Images: "Performans",
  Performance: "Performans",
  Performans: "Performans",
  "AI/GEO": "GEO",
};

/** Tek bir bulguyu Seobility-tarzı kovaya eşler (saf, deterministik). */
export function bucketForFinding(f: Finding): Bucket {
  // En uzun eşleşen öneki bul (spesifik > genel).
  let best: { len: number; bucket: Bucket } | null = null;
  for (const [prefix, bucket] of ID_PREFIX_BUCKET) {
    if (f.id === prefix || f.id.startsWith(prefix + "/") || f.id.startsWith(prefix)) {
      if (!best || prefix.length > best.len) best = { len: prefix.length, bucket };
    }
  }
  if (best) return best.bucket;
  return CATEGORY_BUCKET[f.category] ?? "Teknik";
}

/**
 * Skorlama ağırlıkları — genel skor kova skorlarının AĞIRLIKLI ORTALAMASIDIR.
 * Bu, tek bir zayıf alanın (ör. render-blocking → Performans) genel skoru
 * 24'e çakmasını önler; Seobility gibi "kötü ama düzeltilebilir" bandı verir.
 */
export const BUCKET_WEIGHT: Record<Bucket, number> = {
  Meta: 0.15,
  Teknik: 0.15,
  İçerik: 0.13,
  Yapı: 0.12,
  Performans: 0.12,
  Sunucu: 0.1,
  Linkler: 0.1,
  Mobil: 0.08,
  GEO: 0.05,
};

/**
 * Dengeli severity cezaları (motorun 25/12/5/2'sinden daha yumuşak). Kritik hâlâ
 * ısırır ama tek bulgu bir kovayı sıfırlamaz; "bilgi" (belirsiz/manuel-doğrula) = 0.
 */
const BUCKET_PENALTY: Record<Severity, number> = {
  critical: 30,
  high: 16,
  medium: 9,
  low: 4,
  info: 0,
};

/**
 * Kova cezası azalan-getiri ile birikir: en ağır bulgu tam, sonrakiler 0.9^rank
 * ile azalarak sayılır. Böylece küçük sorunlar bir kovayı sıfırlamaz ama gerçek bir
 * yığın kovayı Seobility'nin
 * gördüğü ~45-65 zayıf-nokta bandına indirir. Genel skor kovaların AĞIRLIKLI
 * ortalaması olduğundan tek kova genel skoru 24'e çakamaz (kalibrasyon).
 */
function decayedPenalty(findings: Finding[]): number {
  const penalties = findings
    .map((f) => BUCKET_PENALTY[f.severity])
    .filter((p) => p > 0)
    .sort((a, b) => b - a);
  let total = 0;
  for (let i = 0; i < penalties.length; i++) total += penalties[i] * Math.pow(0.9, i);
  return total;
}

export interface BucketScore {
  key: Bucket;
  labelEn: string;
  score: number;
  grade: string;
  counts: { critical: number; warning: number; info: number };
  findings: Finding[];
}

/** Severity → müşteri-yönlü sayaç sınıfı. */
export function issueClass(sev: Severity): "critical" | "warning" | "info" {
  if (sev === "critical" || sev === "high") return "critical";
  if (sev === "medium" || sev === "low") return "warning";
  return "info";
}

/**
 * Bulgu listesinden kova-başına skor üretir. Her kova 100'den başlar, o kovadaki
 * bulguların severity cezaları düşülür (motorun genel skorlamasıyla tutarlı).
 * Hiç (ceza-veren) bulgusu olmayan kova = 100 (ör. Seobility Meta 100).
 */
export function computeBucketScores(findings: Finding[]): BucketScore[] {
  const byBucket = new Map<Bucket, Finding[]>();
  for (const b of BUCKETS) byBucket.set(b, []);
  for (const f of findings) byBucket.get(bucketForFinding(f))!.push(f);

  const order: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
  return BUCKETS.map((key) => {
    const fs = byBucket.get(key)!.slice().sort((a, b) => order[a.severity] - order[b.severity]);
    const counts = { critical: 0, warning: 0, info: 0 };
    for (const f of fs) counts[issueClass(f.severity)]++;
    const score = Math.max(0, Math.round(100 - decayedPenalty(fs)));
    return { key, labelEn: BUCKET_LABEL_EN[key], score, grade: scoreGrade(score), counts, findings: fs };
  });
}

export interface DeepScore {
  overall: number;
  grade: string;
  buckets: BucketScore[];
  issues: { critical: number; warning: number; info: number; total: number };
}

/**
 * Tüm skorlamayı üretir. Genel skor = kova skorlarının AĞIRLIKLI ORTALAMASI
 * (raw ceza toplamı DEĞİL) — dengeli, tek zayıf alan genel skoru çökertmez.
 */
export function scoreDeep(findings: Finding[]): DeepScore {
  const buckets = computeBucketScores(findings);
  let wsum = 0;
  let w = 0;
  for (const b of buckets) {
    const weight = BUCKET_WEIGHT[b.key];
    wsum += b.score * weight;
    w += weight;
  }
  const overall = w > 0 ? Math.round(wsum / w) : 100;
  const issues = { critical: 0, warning: 0, info: 0, total: findings.length };
  for (const f of findings) issues[issueClass(f.severity)]++;
  return { overall, grade: scoreGrade(overall), buckets, issues };
}

/**
 * Bir bulgunun performans ölçüm türü — rapor "gerçek ölçüm mü tahmin mi" etiketi.
 * PSI/Lighthouse = measured; HTML'den çıkarılan sinyaller = estimated.
 */
export function measurementLabel(id: string): "measured" | "estimated" | null {
  if (id.startsWith("deep/psi") || id === "crawl/cwv/lighthouse") return "measured";
  if (id.startsWith("live/performance") || id.startsWith("crawl/perf") || id === "crawl/cwv/no-lighthouse")
    return "estimated";
  return null;
}
