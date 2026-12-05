import type { Finding } from "../core/finding.js";
import type { CrawlRule } from "./types.js";
import { L } from "../core/i18n.js";
import { isIndexable } from "./indexable.js";

/** Taranan sayfalar arasında yinelenen meta description. */
export const duplicateDescriptionRule: CrawlRule = {
  kind: "crawl",
  id: "crawl/duplicate-description",
  title: "Sayfalar arası yinelenen meta description",
  category: "On-Page",
  run(ctx): Finding[] {
    const findings: Finding[] = [];
    const groups = new Map<string, string[]>();
    for (const p of ctx.pages.filter(isIndexable)) {
      const d = p.metaDescription.trim().toLowerCase();
      if (!d) continue;
      if (!groups.has(d)) groups.set(d, []);
      groups.get(d)!.push(p.url);
    }
    const dups = [...groups.entries()].filter(([, urls]) => urls.length > 1);
    if (dups.length === 0) return findings;

    const evidence = dups
      .slice(0, 5)
      .map(([desc, urls]) => L(`"${desc.slice(0, 70)}…" → ${urls.length} sayfa:\n    ${urls.slice(0, 4).join("\n    ")}`, `"${desc.slice(0, 70)}…" → ${urls.length} pages:\n    ${urls.slice(0, 4).join("\n    ")}`))
      .join("\n");
    findings.push({
      id: "crawl/duplicate-description/dupes",
      title: L(`${dups.length} meta description birden fazla sayfada tekrar ediyor`, `${dups.length} meta description(s) duplicated across pages`),
      category: "On-Page",
      severity: "low",
      evidence,
      remediation:
        L("Her sayfaya sayfaya özgü meta description yazın; yinelenen açıklamalar SERP tıklama oranını düşürür.", "Write a page-specific meta description for each page; duplicates lower click-through rate in search results."),
    });
    return findings;
  },
};
