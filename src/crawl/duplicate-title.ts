import type { Finding } from "../core/finding.js";
import type { CrawlRule } from "./types.js";
import { L } from "../core/i18n.js";
import { isIndexable } from "./indexable.js";

/** Taranan sayfalar arasında yinelenen <title>. */
export const duplicateTitleRule: CrawlRule = {
  kind: "crawl",
  id: "crawl/duplicate-title",
  title: "Sayfalar arası yinelenen <title>",
  category: "On-Page",
  run(ctx): Finding[] {
    const findings: Finding[] = [];
    const groups = new Map<string, string[]>();
    for (const p of ctx.pages.filter(isIndexable)) {
      const t = p.title.trim().toLowerCase();
      if (!t) continue;
      if (!groups.has(t)) groups.set(t, []);
      groups.get(t)!.push(p.url);
    }
    const dups = [...groups.entries()].filter(([, urls]) => urls.length > 1);
    if (dups.length === 0) return findings;

    const evidence = dups
      .slice(0, 5)
      .map(([, urls]) => L(`"${ctx.pagesByUrl.get(urls[0])?.title ?? ""}" → ${urls.length} sayfa:\n    ${urls.slice(0, 4).join("\n    ")}`, `"${ctx.pagesByUrl.get(urls[0])?.title ?? ""}" → ${urls.length} pages:\n    ${urls.slice(0, 4).join("\n    ")}`))
      .join("\n");
    findings.push({
      id: "crawl/duplicate-title/dupes",
      title: L(`${dups.length} title birden fazla sayfada tekrar ediyor`, `${dups.length} title(s) duplicated across pages`),
      category: "On-Page",
      severity: "medium",
      evidence,
      remediation:
        L("Her sayfaya benzersiz bir <title> verin; yinelenen başlıklar Google'da keyword yamyamlığı ve zayıf snippet'e yol açar.", "Give every page a unique <title>; duplicates cause keyword cannibalization and weak snippets in Google."),
    });
    return findings;
  },
};
