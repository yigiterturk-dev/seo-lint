import type { Finding } from "../core/finding.js";
import type { CrawlRule } from "./types.js";
import type { CrawledPage } from "./types.js";
import { L } from "../core/i18n.js";

/** Bir sayfadaki tüm JSON-LD node'larını (graph dahil) düzleştir. */
function collectNodes(page: CrawledPage): any[] {
  const nodes: any[] = [];
  for (const b of page.root.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const parsed = JSON.parse(b.text.trim());
      const arr = Array.isArray(parsed) ? parsed : parsed["@graph"] ? parsed["@graph"] : [parsed];
      for (const n of arr) if (n && typeof n === "object") nodes.push(n);
    } catch {
      /* invalid-json zaten live/structured-data yakalıyor */
    }
  }
  return nodes;
}

function typeOf(node: any): string[] {
  const t = node["@type"];
  if (typeof t === "string") return [t];
  if (Array.isArray(t)) return t.map(String);
  return [];
}

const REQUIRED: Record<string, string[]> = {
  Product: ["name", "offers"],
  Article: ["headline"],
  NewsArticle: ["headline"],
  BlogPosting: ["headline"],
  FAQPage: ["mainEntity"],
  BreadcrumbList: ["itemListElement"],
  Organization: ["name"],
};

/**
 * Zengin yapılandırılmış veri doğrulaması (crawl geneli, additive):
 * BreadcrumbList / FAQPage / Product / Article / Organization varlığı + şekil kontrolü.
 * live/structured-data'nın generic kontrolünü tekrar etmez; tip-özel eksik alanları raporlar.
 */
export const structuredDataTypesRule: CrawlRule = {
  kind: "crawl",
  id: "crawl/structured-data",
  title: "Zengin schema doğrulaması (Product/Article/FAQ/Breadcrumb/Org)",
  category: "Structured Data",
  run(ctx): Finding[] {
    const findings: Finding[] = [];
    const seenTypes = new Set<string>();
    const shapeIssues: string[] = [];
    let orgSeen = false;

    for (const p of ctx.pages) {
      for (const node of collectNodes(p)) {
        const types = typeOf(node);
        for (const t of types) {
          seenTypes.add(t);
          if (t === "Organization") orgSeen = true;
          const req = REQUIRED[t];
          if (req) {
            const missing = req.filter((k) => node[k] === undefined || node[k] === null || node[k] === "");
            if (missing.length > 0) {
              shapeIssues.push(`${t} (${p.url}): eksik ${missing.join(", ")}`);
            }
          }
        }
      }
    }

    if (shapeIssues.length > 0) {
      findings.push({
        id: "crawl/structured-data/shape",
        title: L(`${shapeIssues.length} schema node'unda zorunlu alan eksik`, `${shapeIssues.length} schema nodes are missing required fields`),
        category: "Structured Data",
        severity: "medium",
        evidence: shapeIssues.slice(0, 10).join("\n"),
        remediation:
          L("Rich result için zorunlu alanları doldurun (Product→offers, Article→headline, FAQPage→mainEntity, BreadcrumbList→itemListElement). Google Rich Results Test ile doğrulayın.", "Fill required fields for rich results (Product→offers, Article→headline, FAQPage→mainEntity, BreadcrumbList→itemListElement). Validate with Google's Rich Results Test."),
      });
    }

    // Organization/entity şeması yoksa bilgi (GEO/E-E-A-T için önemli)
    if (!orgSeen) {
      findings.push({
        id: "crawl/structured-data/no-organization",
        title: L("Organization schema hiçbir sayfada bulunamadı", "No Organization schema on any page"),
        category: "Structured Data",
        severity: "low",
        evidence: L(`Taranan ${ctx.pages.length} sayfada @type Organization yok. Bulunan tipler: ${[...seenTypes].slice(0, 8).join(", ") || "yok"}`, `No @type Organization across ${ctx.pages.length} crawled pages. Types found: ${[...seenTypes].slice(0, 8).join(", ") || "none"}`),
        remediation:
          L("Ana sayfaya Organization (name, url, logo, sameAs) JSON-LD ekleyin; hem knowledge panel hem AI motorları için varlık (entity) netliği sağlar.", "Add Organization JSON-LD (name, url, logo, sameAs) to the homepage; it gives entity clarity for knowledge panels and AI engines."),
        snippet:
          '<script type="application/ld+json">\n{\n  "@context":"https://schema.org",\n  "@type":"Organization",\n  "name":"Marka Adı",\n  "url":"https://example.com",\n  "logo":"https://example.com/logo.png",\n  "sameAs":["https://twitter.com/marka"]\n}\n</script>',
      });
    } else {
      findings.push({
        id: "crawl/structured-data/types-summary",
        title: L(`Schema tipleri: ${[...seenTypes].slice(0, 8).join(", ")}`, `Schema types: ${[...seenTypes].slice(0, 8).join(", ")}`),
        category: "Structured Data",
        severity: "info",
        evidence: L(`Crawl genelinde bulunan @type'lar: ${[...seenTypes].join(", ")}`, `@types found across the crawl: ${[...seenTypes].join(", ")}`),
        remediation: L("Bilgi amaçlı. İçerik türlerinize uygun ek schema (Breadcrumb, FAQ, Product) fırsatlarını değerlendirin.", "Informational. Consider additional schema matching your content (Breadcrumb, FAQ, Product)."),
      });
    }

    return findings;
  },
};
