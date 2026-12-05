import type { Finding } from "../core/finding.js";
import type { CrawlRule } from "./types.js";
import { L } from "../core/i18n.js";
import { isIndexable } from "./indexable.js";

/** Taranan tüm sayfalarda eksik ya da yinelenen (birden fazla) H1. */
export const h1AuditRule: CrawlRule = {
  kind: "crawl",
  id: "crawl/h1",
  title: "Sayfa başına H1 denetimi (crawl geneli)",
  category: "On-Page",
  run(ctx): Finding[] {
    const findings: Finding[] = [];
    const missing = ctx.pages.filter((p) => isIndexable(p) && p.h1s.length === 0);
    const multiple = ctx.pages.filter((p) => isIndexable(p) && p.h1s.length > 1);

    if (missing.length > 0) {
      findings.push({
        id: "crawl/h1/missing",
        title: L(`${missing.length} sayfada H1 yok`, `${missing.length} pages have no H1`),
        category: "On-Page",
        severity: "high",
        evidence: missing.slice(0, 8).map((p) => p.url).join("\n"),
        remediation: L("Her sayfada sayfanın ana konusunu anlatan tek bir <h1> bulunsun.", "Each page should have a single <h1> describing its main topic."),
      });
    }
    if (multiple.length > 0) {
      findings.push({
        id: "crawl/h1/multiple",
        title: L(`${multiple.length} sayfada birden fazla H1`, `${multiple.length} pages have multiple H1s`),
        category: "On-Page",
        severity: "medium",
        evidence: multiple.slice(0, 8).map((p) => `${p.h1s.length}× → ${p.url}`).join("\n"),
        remediation: L("Sayfa başına tek H1 tutun; ek başlıkları H2/H3'e indirin.", "Keep one H1 per page; demote the others to H2/H3."),
      });
    }
    return findings;
  },
};
