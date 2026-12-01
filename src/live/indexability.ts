import type { LiveRule } from "../core/rule.js";
import type { Finding } from "../core/finding.js";
import { L } from "../core/i18n.js";

/**
 * Indexability sinyalleri: meta robots noindex kazası, canonical tag,
 * viewport, lang attribute, favicon.
 */
export const indexabilityRule: LiveRule = {
  kind: "live",
  id: "live/indexability",
  title: "Indexability (noindex/canonical/viewport/lang/favicon)",
  category: "Indexability",
  run(ctx): Finding[] {
    const findings: Finding[] = [];

    // meta robots noindex — PROD'da kaza = kritik
    const robotsMeta = ctx.root.querySelector('meta[name="robots"]');
    const robotsContent = (robotsMeta?.getAttribute("content") || "").toLowerCase();
    const xRobots = (ctx.headers["x-robots-tag"] || "").toLowerCase();
    if (robotsContent.includes("noindex") || xRobots.includes("noindex")) {
      findings.push({
        id: "live/indexability/noindex",
        title: L("Sayfa noindex ile işaretli (arama motorlarına kapalı)", "Page is marked noindex (hidden from search engines)"),
        category: "Indexability",
        severity: "critical",
        evidence: robotsContent.includes("noindex")
          ? `<meta name="robots" content="${robotsContent}">`
          : `X-Robots-Tag: ${xRobots}`,
        remediation:
          L("Prod sayfası indexlenecekse noindex'i kaldırın. Bu genelde staging ayarının prod'a sızmasıdır.", "If this production page should be indexed, remove noindex. This is usually a staging setting leaking into production."),
      });
    }

    // canonical
    const canonical = ctx.root.querySelector('link[rel="canonical"]');
    const canonicalHref = canonical?.getAttribute("href")?.trim();
    if (!canonical || !canonicalHref) {
      findings.push({
        id: "live/indexability/no-canonical",
        title: L("Canonical link yok", "No canonical link"),
        category: "Indexability",
        severity: "medium",
        evidence: L('<link rel="canonical"> bulunamadı.', '<link rel="canonical"> not found.'),
        remediation: L("Duplicate içerik cezasını önlemek için her sayfaya self-canonical <link rel=\"canonical\"> ekleyin.", "Add a self-referencing <link rel=\"canonical\"> to every page to avoid duplicate-content issues."),
      });
    } else if (canonicalHref.startsWith("/") || !/^https?:\/\//.test(canonicalHref)) {
      findings.push({
        id: "live/indexability/relative-canonical",
        title: L("Canonical URL göreli (mutlak olmalı)", "Canonical URL is relative (should be absolute)"),
        category: "Indexability",
        severity: "low",
        evidence: `href="${canonicalHref}"`,
        remediation: L("Canonical'ı tam mutlak URL olarak verin (https://alan-adi/…).", "Provide the canonical as a full absolute URL (https://your-domain/…)."),
      });
    }

    // viewport
    const viewport = ctx.root.querySelector('meta[name="viewport"]');
    if (!viewport) {
      findings.push({
        id: "live/indexability/no-viewport",
        title: L("Viewport meta yok (mobil uyumsuz)", "No viewport meta (not mobile-friendly)"),
        category: "Performance",
        severity: "high",
        evidence: L('<meta name="viewport"> bulunamadı.', '<meta name="viewport"> not found.'),
        remediation: L('<meta name="viewport" content="width=device-width, initial-scale=1"> ekleyin; mobil sıralama için şart.', 'Add <meta name="viewport" content="width=device-width, initial-scale=1">; required for mobile ranking.'),
      });
    }

    // lang attribute
    const htmlEl = ctx.root.querySelector("html");
    const lang = htmlEl?.getAttribute("lang")?.trim();
    if (!lang) {
      findings.push({
        id: "live/indexability/no-lang",
        title: L("<html lang> attribute'u yok", "<html> has no lang attribute"),
        category: "Internationalization",
        severity: "medium",
        evidence: L("<html> etiketinde lang attribute'u yok.", "The <html> tag has no lang attribute."),
        remediation: L('Dili belirtin: <html lang="tr"> ya da hedef dil.', 'Declare the language: <html lang="en"> or your target language.'),
      });
    }

    // favicon
    const favicon = ctx.root.querySelector(
      'link[rel="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"]',
    );
    if (!favicon) {
      findings.push({
        id: "live/indexability/no-favicon",
        title: L("Favicon tanımlı değil", "No favicon defined"),
        category: "On-Page",
        severity: "low",
        evidence: L('<link rel="icon"> bulunamadı.', '<link rel="icon"> not found.'),
        remediation: L("Favicon ekleyin; SERP marka görünürlüğü ve tarayıcı sekmesi için.", "Add a favicon, for brand visibility in search results and browser tabs."),
      });
    }

    return findings;
  },
};
