import type { Finding } from "../core/finding.js";
import type { CrawlRule } from "./types.js";
import { L } from "../core/i18n.js";

/** Taranan sayfalarda 2+ hop'lu yönlendirme zincirleri. */
export const redirectChainsRule: CrawlRule = {
  kind: "crawl",
  id: "crawl/redirect-chains",
  title: "Yönlendirme zincirleri",
  category: "Crawlability",
  run(ctx): Finding[] {
    const findings: Finding[] = [];
    const chains = ctx.pages.filter((p) => p.redirectChain.length >= 2);
    if (chains.length === 0) return findings;

    const evidence = chains
      .slice(0, 6)
      .map((p) => {
        const hops = p.redirectChain.map((h) => `${h.status} ${h.url}`).join("\n      → ");
        return `${p.url}\n      → ${hops}\n      → ${p.finalUrl}`;
      })
      .join("\n");
    findings.push({
      id: "crawl/redirect-chains/multi-hop",
      title: L(`${chains.length} sayfada çok adımlı yönlendirme zinciri (2+ hop)`, `${chains.length} pages have multi-step redirect chains (2+ hops)`),
      category: "Crawlability",
      severity: "medium",
      evidence,
      remediation:
        L("Zincirleri tek bir 301'e indirin (A→C, A→B→C değil). Her hop link equity kaybı + gecikme demektir.", "Collapse chains into a single 301 (A→C, not A→B→C). Every hop costs link equity and latency."),
    });
    return findings;
  },
};
