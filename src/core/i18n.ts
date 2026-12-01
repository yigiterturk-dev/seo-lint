import { AsyncLocalStorage } from "node:async_hooks";
import type { Finding } from "./finding.js";

/**
 * Bulgu yerelleştirmesi (additive).
 *
 * Türkçe metin kural dosyalarında gömülü kalır (varsayılan ve mevcut testler
 * bunu bekler). İngilizce, bulgu `id`'sine bağlı bu sözlükten çözülür ve
 * `params` değerleri `{ad}` yer tutucularına yerleştirilir. Bir id sözlükte
 * yoksa Türkçe metne düşülür — böylece kalan kurallar çevrilmeden de çıktı
 * geçerli olur.
 */

export type Lang = "tr" | "en";

const langStore = new AsyncLocalStorage<Lang>();

/** `fn` içinde (await'ler dahil) çalışan kurallar `L()` ile bu dili görür. */
export function withLang<T>(lang: Lang, fn: () => T): T {
  return langStore.run(lang, fn);
}

/**
 * Kural metni: TR varsayılan, `withLang("en")` içindeyse EN. Sözlükten farkı:
 * interpolasyon kural içinde kalır, `params` gerekmez.
 */
export function L(tr: string, en: string): string {
  return langStore.getStore() === "en" ? en : tr;
}

interface Text {
  title?: string;
  evidence?: string;
  remediation?: string;
}

const en: Record<string, Text> = {
  // ── Öncelikli turda çevrilenler ──────────────────────────────────────────
  "live/structured-data/invalid-json": {
    title: "Invalid JSON-LD (block #{index})",
    evidence: "Parse error: {error}\n{raw}",
    remediation: "Fix the JSON-LD syntax; an invalid block is ignored by Google.",
  },
  "crawl/orphan-pages/sitemap-unlinked": {
    title: "{count} sitemap URLs not linked from any page (orphan)",
    remediation:
      "Add internal links to orphan pages (menu, related content, breadcrumb). Being in the sitemap alone is not enough for discovery and authority flow.",
  },
  "crawl/canonical-conflicts/cross-origin": {
    title: "{count} pages have a canonical pointing to a different origin",
    remediation:
      "A canonical to a different origin can drop the page from the index. Unless intentional, use a self-canonical.",
  },
  "crawl/canonical-conflicts/non-self": {
    title: "{count} pages have a canonical pointing to a different URL than themselves",
    remediation:
      "If the canonical points to another page, this page is not indexed. Unless consolidation is intentional, switch to a self-canonical.",
  },
  "crawl/hreflang-matrix/invalid-code": {
    title: "Invalid hreflang code: {codes}",
    evidence: "Invalid codes: {codes}",
    remediation: "Provide hreflang values as ISO 639-1 language (+ optional ISO 3166-1 country), e.g. en, tr, en-US.",
  },
  "crawl/hreflang-matrix/non-reciprocal": {
    title: "{count} hreflang links are not reciprocal",
    remediation:
      "hreflang must be reciprocal: if language A points to B, B must point back to A, otherwise Google ignores the tags.",
  },
};

/** İngilizce var mı (testler ve kapsam raporu için). */
export function hasEnglish(id: string): boolean {
  return Object.hasOwn(en, id);
}

function fill(text: string, params: Finding["params"]): string {
  if (!params) return text;
  return text.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key) => {
    const value = params[key];
    return value === undefined || value === null ? match : String(value);
  });
}

/**
 * Bir bulguyu istenen dilde döndürür. `en` için önce sözlük denenir; eksik alan
 * veya eksik id durumunda ilgili Türkçe alan korunur (tam fallback).
 */
export function localizeFinding(finding: Finding, lang: Lang): Finding {
  if (lang !== "en") return finding;
  const text = en[finding.id];
  if (!text) return finding;
  return {
    ...finding,
    title: text.title ? fill(text.title, finding.params) : finding.title,
    evidence: text.evidence ? fill(text.evidence, finding.params) : finding.evidence,
    remediation: text.remediation ? fill(text.remediation, finding.params) : finding.remediation,
  };
}

/** Bulgu listesini dille birlikte yerelleştirir. */
export function localizeFindings(findings: Finding[], lang: Lang): Finding[] {
  if (lang !== "en") return findings;
  return findings.map((finding) => localizeFinding(finding, lang));
}

/** Sözlükteki İngilizce giriş sayısı (ilerleme göstergesi). */
export function englishEntryCount(): number {
  return Object.keys(en).length;
}
