import type { Finding } from "../core/finding.js";
import type { CrawlRule } from "./types.js";
import { normalizeUrl } from "./crawler.js";
import { L } from "../core/i18n.js";
import { isIndexable } from "./indexable.js";

interface HreflangEntry {
  lang: string;
  href: string;
}

function readHreflang(page: { root: { querySelectorAll: (s: string) => any[] }; finalUrl: string }): HreflangEntry[] {
  const links = page.root.querySelectorAll('link[rel="alternate"][hreflang]');
  return links
    .map((l: any) => ({
      lang: (l.getAttribute("hreflang") || "").trim(),
      href: normalizeUrl((l.getAttribute("href") || "").trim(), page.finalUrl) || "",
    }))
    .filter((e: HreflangEntry) => e.lang && e.href);
}

const LANG_RE = /^[a-z]{2,3}(-[a-z]{4})?(-[a-z]{2})?$/i; // dil[-Yazı][-BÖLGE]: zh-Hans-DE geçerli (Google ISO 15924 kabul eder)

/**
 * hreflang matris tutarlılığı (crawl geneli):
 *  - geçersiz dil kodları,
 *  - karşılıklılık (reciprocity): A→B diyorsa B→A demeli.
 */
export const hreflangMatrixRule: CrawlRule = {
  kind: "crawl",
  id: "crawl/hreflang-matrix",
  title: "hreflang matris tutarlılığı (karşılıklılık + kodlar)",
  category: "Internationalization",
  run(ctx): Finding[] {
    const findings: Finding[] = [];

    // url → hreflang setleri
    const byUrl = new Map<string, HreflangEntry[]>();
    for (const p of ctx.pages.filter(isIndexable)) {
      const entries = readHreflang(p as any);
      if (entries.length > 0) byUrl.set(p.url, entries);
    }
    if (byUrl.size === 0) return findings;

    // Geçersiz kodlar
    const invalid = new Set<string>();
    for (const entries of byUrl.values()) {
      for (const e of entries) {
        if (e.lang.toLowerCase() !== "x-default" && !LANG_RE.test(e.lang)) invalid.add(e.lang);
      }
    }
    if (invalid.size > 0) {
      findings.push({
        id: "crawl/hreflang-matrix/invalid-code",
        title: L(`Geçersiz hreflang kodu: ${[...invalid].slice(0, 8).join(", ")}`, `Invalid hreflang code: ${[...invalid].slice(0, 8).join(", ")}`),
        category: "Internationalization",
        severity: "medium",
        evidence: L(`Geçersiz kodlar: ${[...invalid].join(", ")}`, `Invalid codes: ${[...invalid].join(", ")}`),
        remediation: L("hreflang değerlerini ISO 639-1 dil (+ opsiyonel ISO 3166-1 ülke) formatında verin (ör. en, tr, en-US).", "Provide hreflang values as ISO 639-1 language (+ optional ISO 3166-1 country), e.g. en, tr, en-US."),
        params: { count: invalid.size, codes: [...invalid].slice(0, 8).join(", ") },
      });
    }

    // Karşılıklılık: yalnızca her iki uç da tarandıysa doğrulanabilir
    const nonReciprocal: string[] = [];
    for (const [url, entries] of byUrl) {
      for (const e of entries) {
        if (e.lang.toLowerCase() === "x-default") continue;
        const target = ctx.pagesByUrl.get(e.href);
        if (!target) continue; // taranmadıysa doğrulayamayız
        const back = byUrl.get(e.href);
        if (!back || !back.some((b) => normalizeUrl(b.href, e.href) === url)) {
          nonReciprocal.push(L(`${url}\n      → ${e.lang}: ${e.href} (geri referans yok)`, `${url}\n      → ${e.lang}: ${e.href} (no return link)`));
        }
      }
    }
    if (nonReciprocal.length > 0) {
      findings.push({
        id: "crawl/hreflang-matrix/non-reciprocal",
        title: L(`${nonReciprocal.length} hreflang bağı karşılıklı değil`, `${nonReciprocal.length} hreflang links are not reciprocal`),
        category: "Internationalization",
        severity: "medium",
        evidence: nonReciprocal.slice(0, 6).join("\n"),
        remediation:
          L("hreflang karşılıklı olmalı: A dili B'yi gösteriyorsa B de A'yı geri göstermeli, yoksa Google etiketleri yok sayar.", "hreflang must be reciprocal: if language A points to B, B must point back to A, otherwise Google ignores the tags."),
        params: { count: nonReciprocal.length },
      });
    }

    return findings;
  },
};
