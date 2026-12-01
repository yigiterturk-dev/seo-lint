import type { LiveRule } from "../core/rule.js";
import type { Finding } from "../core/finding.js";
import { L } from "../core/i18n.js";

/**
 * JSON-LD schema.org yapılandırılmış veri: varlık + geçerli JSON + @context/@type.
 */
export const structuredDataRule: LiveRule = {
  kind: "live",
  id: "live/structured-data",
  title: "Yapılandırılmış veri (JSON-LD schema.org)",
  category: "Structured Data",
  run(ctx): Finding[] {
    const findings: Finding[] = [];
    const blocks = ctx.root.querySelectorAll('script[type="application/ld+json"]');

    if (blocks.length === 0) {
      findings.push({
        id: "live/structured-data/none",
        title: L("JSON-LD yapılandırılmış veri yok", "No JSON-LD structured data"),
        category: "Structured Data",
        severity: "medium",
        evidence: L('script[type="application/ld+json"] bulunamadı.', 'script[type="application/ld+json"] not found.'),
        remediation:
          L("İçerik türüne uygun schema.org JSON-LD ekleyin (Organization, WebSite, Product, Article, BreadcrumbList…). Rich result uygunluğu sağlar.", "Add schema.org JSON-LD matching your content type (Organization, WebSite, Product, Article, BreadcrumbList…). Enables rich result eligibility."),
      });
      return findings;
    }

    let validCount = 0;
    const types = new Set<string>();
    blocks.forEach((b, i) => {
      const raw = b.text.trim();
      try {
        const parsed = JSON.parse(raw);
        const nodes = Array.isArray(parsed) ? parsed : parsed["@graph"] ? parsed["@graph"] : [parsed];
        let ok = false;
        for (const n of nodes) {
          if (n && typeof n === "object" && (n["@type"] || n["@context"])) {
            ok = true;
            const t = n["@type"];
            if (typeof t === "string") types.add(t);
            else if (Array.isArray(t)) t.forEach((x) => types.add(String(x)));
          }
        }
        if (ok) validCount++;
        else
          findings.push({
            id: "live/structured-data/no-type",
            title: L(`JSON-LD bloğunda @type/@context yok (#${i + 1})`, `JSON-LD block has no @type/@context (#${i + 1})`),
            category: "Structured Data",
            severity: "low",
            evidence: raw.slice(0, 120),
            remediation: L("Her JSON-LD nesnesine @context ve @type ekleyin.", "Add @context and @type to every JSON-LD object."),
          });
      } catch (err) {
        findings.push({
          id: "live/structured-data/invalid-json",
          title: `Geçersiz JSON-LD (blok #${i + 1})`,
          category: "Structured Data",
          severity: "high",
          evidence: `Parse hatası: ${String(err).slice(0, 80)}\n${raw.slice(0, 100)}`,
          remediation: "JSON-LD sözdizimini düzeltin; geçersiz blok Google tarafından yok sayılır.",
          params: { index: i + 1, error: String(err).slice(0, 80), raw: raw.slice(0, 100) },
        });
      }
    });

    if (validCount > 0 && types.size > 0) {
      findings.push({
        id: "live/structured-data/present",
        title: L(`JSON-LD mevcut (tipler: ${[...types].slice(0, 6).join(", ")})`, `JSON-LD present (types: ${[...types].slice(0, 6).join(", ")})`),
        category: "Structured Data",
        severity: "info",
        evidence: L(`${validCount} geçerli blok bulundu.`, `${validCount} valid blocks found.`),
        remediation: L("Bilgi amaçlı: yapılandırılmış veri mevcut. Google Rich Results Test ile doğrulayın.", "Informational: structured data is present. Validate it with Google's Rich Results Test."),
      });
    }

    return findings;
  },
};
