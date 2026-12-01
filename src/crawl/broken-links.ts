import type { Finding } from "../core/finding.js";
import type { CrawlRule } from "./types.js";
import { L } from "../core/i18n.js";

const MAX_INTERNAL = 40;
const MAX_EXTERNAL = 20;

/** Taranan tüm sayfalardan iç + dış link örnekleyip 4xx/5xx kontrolü. */
export const brokenLinksRule: CrawlRule = {
  kind: "crawl",
  id: "crawl/broken-links",
  title: "Kırık link örneklemesi (iç + dış)",
  category: "Crawlability",
  async run(ctx): Promise<Finding[]> {
    const findings: Finding[] = [];

    const internal = new Set<string>();
    const external = new Set<string>();
    const crawledOk = new Set(ctx.pages.filter((p) => p.ok).map((p) => p.url));
    for (const p of ctx.pages) {
      for (const l of p.internalLinks) if (!crawledOk.has(l)) internal.add(l);
      for (const l of p.externalLinks) external.add(l);
    }

    const internalSample = [...internal].slice(0, MAX_INTERNAL);
    const externalSample = [...external].slice(0, MAX_EXTERNAL);

    const brokenInternal: string[] = [];
    const brokenExternal: string[] = [];
    await Promise.all([
      ...internalSample.map(async (u) => {
        const s = await ctx.probe(u);
        if (s !== null && s >= 400) brokenInternal.push(`${s} ${u}`);
      }),
      ...externalSample.map(async (u) => {
        const s = await ctx.probe(u);
        if (s !== null && s >= 400) brokenExternal.push(`${s} ${u}`);
      }),
    ]);

    if (brokenInternal.length > 0) {
      findings.push({
        id: "crawl/broken-links/internal",
        title: L(`${brokenInternal.length} kırık iç bağlantı (örneklemede)`, `${brokenInternal.length} broken internal links (in sample)`),
        category: "Crawlability",
        severity: "high",
        evidence: brokenInternal.slice(0, 10).join("\n"),
        remediation: L("4xx/5xx dönen iç linkleri düzeltin ya da kaldırın; tarama bütçesi ve UX kaybı.", "Fix or remove internal links returning 4xx/5xx; they waste crawl budget and hurt UX."),
      });
    }
    if (brokenExternal.length > 0) {
      findings.push({
        id: "crawl/broken-links/external",
        title: L(`${brokenExternal.length} kırık dış bağlantı (örneklemede)`, `${brokenExternal.length} broken external links (in sample)`),
        category: "Crawlability",
        severity: "medium",
        evidence: brokenExternal.slice(0, 10).join("\n"),
        remediation: L("Ölü dış linkleri güncelleyin/kaldırın; kullanıcı güvenini ve sayfa kalitesini etkiler.", "Update or remove dead external links; they hurt user trust and page quality."),
      });
    }

    return findings;
  },
};
