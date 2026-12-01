import type { Finding } from "../core/finding.js";
import type { CrawledPage } from "../crawl/types.js";
import { guardedFetch } from "../net/guard.js";
import { L } from "../core/i18n.js";

/**
 * SUNUCU / güvenlik-başlığı analizi (Seobility "Sunucu" kovası).
 * Crawl'da zaten çekilmiş sayfaların header'ları üzerinden çalışır (yeniden fetch YOK),
 * artı ana sayfa için tek zamanlı GET ile yanıt süresi (TTFB proxy) ölçer.
 */

export interface ServerMetrics {
  responseMs: number | null;
  status: number;
  finalUrl: string;
  httpsUpgrade: boolean;
  headersPresent: Record<string, boolean>;
}

const SECURITY_HEADERS: Array<{
  key: string;
  label: string;
  severity: Finding["severity"];
  why: string;
  fix: string;
}> = [
  {
    key: "strict-transport-security",
    label: "HSTS (Strict-Transport-Security)",
    severity: "low",
    why: "HTTPS'i zorlar; SSL-stripping saldırısını ve ilk-istek HTTP sızıntısını engeller.",
    fix: "Sunucuya `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` ekleyin.",
  },
  {
    key: "content-security-policy",
    label: "Content-Security-Policy",
    severity: "low",
    why: "XSS ve veri-enjeksiyonuna karşı en güçlü tarayıcı savunması; güven/kalite sinyali.",
    fix: "En az `Content-Security-Policy: default-src 'self'` ile başlayıp kaynak-kaynak gevşetin.",
  },
  {
    key: "x-content-type-options",
    label: "X-Content-Type-Options",
    severity: "low",
    why: "MIME-sniffing'i kapatır; yanlış içerik-türü ile script çalıştırmayı engeller.",
    fix: "`X-Content-Type-Options: nosniff` ekleyin.",
  },
  {
    key: "x-frame-options",
    label: "X-Frame-Options / frame-ancestors",
    severity: "low",
    why: "Clickjacking'i (görünmez iframe) engeller.",
    fix: "`X-Frame-Options: SAMEORIGIN` veya CSP `frame-ancestors 'self'` kullanın.",
  },
  {
    key: "referrer-policy",
    label: "Referrer-Policy",
    severity: "info",
    why: "Dış sitelere sızan referrer verisini kısar (gizlilik + temiz analytics).",
    fix: "`Referrer-Policy: strict-origin-when-cross-origin` ekleyin.",
  },
];

/** Ana sayfayı tek kez zamanlı GET ederek yanıt süresi ölçer (graceful). */
export async function measureResponseTime(url: string, timeoutMs = 12000): Promise<number | null> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  const started = Date.now();
  try {
    await guardedFetch(url, {
      redirect: "follow",
      signal: ac.signal,
      headers: { "user-agent": "seo-lint/0.1 (+seo-audit-bot)" },
    });
    return Date.now() - started;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

/** HTTP→HTTPS yükseltmesi var mı (http:// istek https:// ile bitiyor mu). */
export async function checkHttpsUpgrade(origin: string, timeoutMs = 8000): Promise<boolean | null> {
  let httpOrigin: string;
  try {
    const u = new URL(origin);
    if (u.protocol !== "https:") return null; // zaten https değil → n/a
    httpOrigin = `http://${u.host}/`;
  } catch {
    return null;
  }
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await guardedFetch(httpOrigin, { redirect: "follow", signal: ac.signal });
    return res.url.startsWith("https://");
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

/**
 * Header setinden güvenlik/sunucu bulguları üretir (SAF — test edilebilir).
 * `mixedContentPages`: HTTPS sayfada http:// asset bulunan sayfalar.
 */
export function analyzeServerHeaders(
  headers: Record<string, string>,
  opts: {
    responseMs: number | null;
    httpsUpgrade: boolean | null;
    mixedContentPages: string[];
    pageCount: number;
  },
): Finding[] {
  const findings: Finding[] = [];
  const has = (k: string) => Object.keys(headers).some((h) => h.toLowerCase() === k);

  // Güvenlik başlıkları
  const missing: string[] = [];
  for (const sh of SECURITY_HEADERS) {
    if (sh.key === "x-frame-options") {
      const csp = headers["content-security-policy"] || "";
      if (has("x-frame-options") || /frame-ancestors/i.test(csp)) continue;
    }
    if (!has(sh.key)) missing.push(sh.label);
  }
  if (missing.length > 0) {
    findings.push({
      id: "deep/server/security-headers",
      title: L(`${missing.length} güvenlik/HTTP başlığı eksik`, `${missing.length} security/HTTP headers missing`),
      category: "Crawlability",
      severity: missing.length >= 4 ? "medium" : "low",
      evidence: L(`Eksik: ${missing.join(", ")}. Güvenlik başlıkları hem koruma hem de arama motoru/kullanıcı güven sinyalidir.`, `Missing: ${missing.join(", ")}. Security headers both protect users and signal trust to search engines and visitors.`),
      remediation:
        L("Sunucu/CDN katmanında eksik güvenlik başlıklarını ekleyin (HSTS, CSP, X-Content-Type-Options, X-Frame-Options, Referrer-Policy).", "Add the missing security headers at the server/CDN layer (HSTS, CSP, X-Content-Type-Options, X-Frame-Options, Referrer-Policy)."),
      snippet:
        "Strict-Transport-Security: max-age=63072000; includeSubDomains\nX-Content-Type-Options: nosniff\nReferrer-Policy: strict-origin-when-cross-origin",
    });
  }

  // Sıkıştırma
  const enc = (headers["content-encoding"] || "").toLowerCase();
  if (!enc.includes("gzip") && !enc.includes("br")) {
    findings.push({
      id: "deep/server/no-compression",
      title: L("Yanıt sıkıştırması kapalı (gzip/br yok)", "Response compression disabled (no gzip/br)"),
      category: "Performance",
      severity: "low",
      evidence: L(`content-encoding: ${enc || "yok"}. Sıkıştırma transfer boyutunu %60-80 düşürür.`, `content-encoding: ${enc || "none"}. Compression cuts transfer size by 60-80%.`),
      remediation: L("Sunucuda Brotli (tercihen) veya gzip sıkıştırmayı açın.", "Enable Brotli (preferred) or gzip compression on the server."),
    });
  }

  // Cache-Control (statik/HTML için en azından bir politika)
  if (!has("cache-control") && !has("etag") && !has("last-modified")) {
    findings.push({
      id: "deep/server/no-cache-headers",
      title: L("Önbellek başlığı yok (Cache-Control / ETag / Last-Modified)", "No caching headers (Cache-Control / ETag / Last-Modified)"),
      category: "Performance",
      severity: "low",
      evidence: L("Yanıtta hiçbir cache/validation başlığı yok; tekrar ziyaretlerde gereksiz yeniden indirme.", "The response has no cache/validation headers; repeat visits re-download unnecessarily."),
      remediation:
        L("HTML için `Cache-Control` + `ETag`, statik varlıklar için uzun `max-age, immutable` ayarlayın.", "Set `Cache-Control` + `ETag` for HTML and a long `max-age, immutable` for static assets."),
    });
  }

  // Yanıt süresi (TTFB proxy)
  if (opts.responseMs != null) {
    let sev: Finding["severity"] = "info";
    if (opts.responseMs > 1200) sev = "medium";
    else if (opts.responseMs > 600) sev = "low";
    findings.push({
      id: "deep/server/response-time",
      title: L(`Sunucu yanıt süresi ~${opts.responseMs}ms`, `Server response time ~${opts.responseMs}ms`),
      category: "Performance",
      severity: sev,
      evidence: L(`Ana sayfa için ölçülen tam yanıt süresi ${opts.responseMs}ms (hedef <600ms). Yüksek TTFB doğrudan LCP'yi geciktirir.`, `Measured full response time for the homepage: ${opts.responseMs}ms (target <600ms). High TTFB directly delays LCP.`),
      remediation:
        sev === "info"
          ? L("Yanıt süresi iyi. Edge/CDN önbelleğiyle bu seviyeyi koruyun.", "Response time is good. Keep it there with edge/CDN caching.")
          : L("Sunucu-tarafı render/DB sorgularını hızlandırın, CDN/edge cache kullanın, TTFB'yi düşürün.", "Speed up server-side rendering/DB queries and use CDN/edge caching to lower TTFB."),
    });
  }

  // HTTP→HTTPS yükseltme
  if (opts.httpsUpgrade === false) {
    findings.push({
      id: "deep/server/no-https-redirect",
      title: L("HTTP sürümü HTTPS'e yönlendirmiyor", "HTTP version does not redirect to HTTPS"),
      category: "Crawlability",
      severity: "medium",
      evidence: L("http:// isteği https://'e 301 ile yükselmedi; duplicate içerik + güvenlik uyarısı riski.", "The http:// request was not upgraded to https:// with a 301; risk of duplicate content and security warnings."),
      remediation: L("Tüm HTTP trafiğini kalıcı (301) olarak HTTPS'e yönlendirin.", "Permanently (301) redirect all HTTP traffic to HTTPS."),
    });
  }

  // Mixed content
  if (opts.mixedContentPages.length > 0) {
    findings.push({
      id: "deep/server/mixed-content",
      title: L(`${opts.mixedContentPages.length} sayfada karışık içerik (HTTPS sayfada http:// kaynak)`, `${opts.mixedContentPages.length} pages with mixed content (http:// resources on HTTPS pages)`),
      category: "Crawlability",
      severity: "medium",
      evidence: opts.mixedContentPages.slice(0, 6).join("\n"),
      remediation: L("Tüm asset URL'lerini https:// yapın veya protokol-göreli/mutlak https kullanın.", "Switch all asset URLs to https:// (absolute https or protocol-relative)."),
    });
  }

  return findings;
}

/** Bir sayfanın HTML'inde http:// ile başlayan asset (img/script/link/iframe src/href) var mı. */
export function pageHasMixedContent(page: CrawledPage): boolean {
  if (!page.finalUrl.startsWith("https://")) return false;
  const html = page.html;
  return /\s(?:src|href)\s*=\s*["']http:\/\/[^"']+["']/i.test(html);
}
