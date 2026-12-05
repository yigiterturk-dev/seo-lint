import type { LiveRule } from "../core/rule.js";
import type { Finding } from "../core/finding.js";
import { L } from "../core/i18n.js";

/**
 * hreflang etiketleri: varsa x-default var mı, dil kodları geçerli mi.
 * Yoksa tek dilli site için bulgu üretmez (info bile değil) — yalnızca hata varsa raporlar.
 */
export const hreflangRule: LiveRule = {
  kind: "live",
  id: "live/hreflang",
  title: "hreflang uluslararasılaştırma",
  category: "Internationalization",
  run(ctx): Finding[] {
    const findings: Finding[] = [];
    const links = ctx.root.querySelectorAll('link[rel="alternate"][hreflang]');
    if (links.length === 0) return findings; // tek dilli olabilir, sorun değil

    const langs = links.map((l) => (l.getAttribute("hreflang") || "").trim());
    const hasXDefault = langs.some((l) => l.toLowerCase() === "x-default");
    const langRe = /^[a-z]{2,3}(-[a-z]{4})?(-[a-z]{2})?$/i; // dil[-Yazı][-BÖLGE]
    const invalid = langs.filter((l) => l.toLowerCase() !== "x-default" && !langRe.test(l));

    if (!hasXDefault) {
      findings.push({
        id: "live/hreflang/no-x-default",
        title: L("hreflang var ama x-default yok", "hreflang present but no x-default"),
        category: "Internationalization",
        severity: "low",
        evidence: L(`Diller: ${langs.join(", ")}`, `Languages: ${langs.join(", ")}`),
        remediation: L('Dil seçilemeyen kullanıcılar için `<link rel="alternate" hreflang="x-default">` ekleyin.', 'Add `<link rel="alternate" hreflang="x-default">` for users whose language is not matched.'),
      });
    }
    if (invalid.length > 0) {
      findings.push({
        id: "live/hreflang/invalid-code",
        title: L(`Geçersiz hreflang kodu: ${invalid.join(", ")}`, `Invalid hreflang code: ${invalid.join(", ")}`),
        category: "Internationalization",
        severity: "medium",
        evidence: L(`Geçersiz: ${invalid.join(", ")}`, `Invalid: ${invalid.join(", ")}`),
        remediation: L("hreflang değerlerini ISO 639-1 dil (+ opsiyonel ISO 3166-1 ülke) formatında verin, ör. en, tr, en-US.", "Provide hreflang values as ISO 639-1 language (+ optional ISO 3166-1 country), e.g. en, tr, en-US."),
      });
    }

    return findings;
  },
};
