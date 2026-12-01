import type { Finding } from "../core/finding.js";
import type { CrawlRule } from "./types.js";
import { L } from "../core/i18n.js";

/**
 * Performans modülü — crawl geneli HTML kaynaklı sinyaller.
 *
 * KOORDİNASYON (tekrar YOK):
 *  - <head> içi render-blocking *script* + HTML boyutu + compression → live/performance.
 *  - Görsel format / width-height / lazy-loading → crawl/images (+ live/images).
 *  - Gerçek Lighthouse LCP/CLS/INP/TBT/skor → crawl/cwv.
 *
 * Bu kural bunların DIŞINDAKİ sinyalleri, crawl'daki tüm sayfalar üzerinden verir:
 *  - Render-blocking stylesheet (<head>'de media'sız <link rel="stylesheet">)
 *  - Kritik origin'ler için preconnect/preload ipucu eksikliği
 *  - Aşırı DOM boyutu (eleman düğüm sayısı)
 *  - Çok sayıda senkron <script> (sayfa geneli)
 * Hepsi HTML sezgiseli → severity olası (medium/low).
 */

const THIRD_PARTY_HINTS = [
  "fonts.googleapis.com",
  "fonts.gstatic.com",
  "www.googletagmanager.com",
  "www.google-analytics.com",
  "connect.facebook.net",
  "cdn.jsdelivr.net",
  "unpkg.com",
  "cdnjs.cloudflare.com",
];

function originOf(url: string, pageOrigin: string): string | null {
  try {
    const u = new URL(url, pageOrigin);
    if (u.origin === pageOrigin) return null; // aynı origin → preconnect gereksiz
    return u.origin;
  } catch {
    return null;
  }
}

export const perfSignalsRule: CrawlRule = {
  kind: "crawl",
  id: "crawl/perf",
  title: "Performans sinyalleri (render-blocking CSS / DOM / preconnect)",
  category: "Performans",
  run(ctx): Finding[] {
    const findings: Finding[] = [];
    if (ctx.pages.length === 0) return findings;

    // ── 1. Render-blocking stylesheet ───────────────────────────────────────
    let worstCss = 0;
    let worstCssPage = "";
    for (const p of ctx.pages) {
      const head = p.root.querySelector("head");
      if (!head) continue;
      let blocking = 0;
      for (const l of head.querySelectorAll('link[rel="stylesheet"]')) {
        const media = (l.getAttribute("media") || "").toLowerCase();
        // media="print" ya da preload olarak yüklenenler render'ı bloklamaz.
        if (media === "print") continue;
        const rel = (l.getAttribute("rel") || "").toLowerCase();
        if (rel.includes("preload")) continue;
        blocking++;
      }
      if (blocking > worstCss) {
        worstCss = blocking;
        worstCssPage = p.url;
      }
    }
    if (worstCss > 2) {
      findings.push({
        id: "crawl/perf/render-blocking-css",
        title: `${worstCss} render-blocking stylesheet (${worstCssPage})`,
        category: "Performans",
        severity: worstCss > 4 ? "medium" : "low",
        evidence: L(`<head> içinde media'sız ${worstCss} <link rel="stylesheet"> ilk boyamayı (FCP/LCP) bloklar.`, `${worstCss} <link rel="stylesheet"> without media in <head> block first paint (FCP/LCP).`),
        remediation:
          L("Kritik CSS'i inline edin; kritik olmayanı `media` hilesi ya da `rel=preload` + onload ile ertelenmiş yükleyin. CSS'i birleştirin.", "Inline critical CSS; defer the rest with the `media` trick or `rel=preload` + onload. Combine stylesheets."),
        snippet: '<link rel="preload" as="style" href="/non-critical.css" onload="this.rel=\'stylesheet\'">',
      });
    }

    // ── 2. Preconnect eksik (üçüncü-parti kritik origin'ler) ────────────────
    const home = ctx.pages[0];
    const homeOrigin = (() => {
      try { return new URL(home.finalUrl).origin; } catch { return ctx.origin; }
    })();
    const preconnected = new Set<string>();
    for (const l of home.root.querySelectorAll('link[rel~="preconnect"], link[rel~="dns-prefetch"]')) {
      const href = l.getAttribute("href");
      if (href) {
        const o = originOf(href, homeOrigin);
        if (o) preconnected.add(o);
      }
    }
    // Sayfada referans verilen üçüncü-parti origin'leri topla.
    const usedThirdParty = new Set<string>();
    for (const el of home.root.querySelectorAll("script[src], link[href], img[src]")) {
      const src = el.getAttribute("src") || el.getAttribute("href") || "";
      if (!src) continue;
      if (THIRD_PARTY_HINTS.some((h) => src.includes(h))) {
        const o = originOf(src, homeOrigin);
        if (o) usedThirdParty.add(o);
      }
    }
    const missingPreconnect = [...usedThirdParty].filter((o) => !preconnected.has(o));
    if (missingPreconnect.length > 0) {
      findings.push({
        id: "crawl/perf/no-preconnect",
        title: L(`${missingPreconnect.length} kritik üçüncü-parti origin için preconnect yok`, `${missingPreconnect.length} critical third-party origins have no preconnect`),
        category: "Performans",
        severity: "low",
        evidence: missingPreconnect.slice(0, 6).join("\n"),
        remediation:
          L("Kritik üçüncü-parti (font/analytics/CDN) origin'lerine `rel=preconnect` ekleyin; bağlantı kurulum gecikmesini (DNS+TLS) LCP öncesi kapatır.", "Add `rel=preconnect` for critical third-party origins (fonts/analytics/CDN); it moves connection setup (DNS+TLS) ahead of LCP."),
        snippet: '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
      });
    }

    // ── 3. Aşırı DOM boyutu ─────────────────────────────────────────────────
    let worstNodes = 0;
    let worstNodePage = "";
    for (const p of ctx.pages) {
      const count = p.root.querySelectorAll("*").length;
      if (count > worstNodes) {
        worstNodes = count;
        worstNodePage = p.url;
      }
    }
    if (worstNodes > 1500) {
      findings.push({
        id: "crawl/perf/large-dom",
        title: L(`Aşırı DOM boyutu (~${worstNodes} eleman, ${worstNodePage})`, `Excessive DOM size (~${worstNodes} elements, ${worstNodePage})`),
        category: "Performans",
        severity: worstNodes > 3000 ? "medium" : "low",
        evidence: L(`En büyük sayfada ~${worstNodes} DOM elemanı. Büyük DOM → yavaş stil/layout, yüksek bellek, kötü INP.`, `~${worstNodes} DOM elements on the largest page. Large DOM → slow style/layout, high memory, poor INP.`),
        remediation:
          L("DOM'u sadeleştirin: liste/tabloları sanallaştırın (virtualization), gereksiz sarmalayıcıları kaldırın. Google hedefi <1500 eleman.", "Simplify the DOM: virtualize long lists/tables and remove unnecessary wrappers. Google's target is <1500 elements."),
      });
    }

    // ── 4. Çok sayıda senkron script (sayfa geneli) ─────────────────────────
    let worstSync = 0;
    let worstSyncPage = "";
    for (const p of ctx.pages) {
      let sync = 0;
      for (const s of p.root.querySelectorAll("script[src]")) {
        const type = (s.getAttribute("type") || "").toLowerCase();
        if (type === "module") continue; // defer gibi
        const hasAsync = s.getAttribute("async") !== undefined && s.getAttribute("async") !== null;
        const hasDefer = s.getAttribute("defer") !== undefined && s.getAttribute("defer") !== null;
        if (!hasAsync && !hasDefer) sync++;
      }
      if (sync > worstSync) {
        worstSync = sync;
        worstSyncPage = p.url;
      }
    }
    if (worstSync > 4) {
      findings.push({
        id: "crawl/perf/many-sync-scripts",
        title: L(`${worstSync} senkron <script> (${worstSyncPage})`, `${worstSync} synchronous <script> (${worstSyncPage})`),
        category: "Performans",
        severity: worstSync > 8 ? "medium" : "low",
        evidence: L(`Sayfa genelinde ${worstSync} async/defer olmayan <script src>. Her biri ayrıştırmayı (parse) bloklar → yüksek TBT/INP.`, `${worstSync} <script src> without async/defer on the page. Each blocks parsing → high TBT/INP.`),
        remediation:
          L("Scriptleri birleştirin ve `defer`/`async` verin ya da `type=module` kullanın; üçüncü-parti scriptleri geciktirin.", "Combine scripts and add `defer`/`async` or use `type=module`; delay third-party scripts."),
      });
    }

    return findings;
  },
};
