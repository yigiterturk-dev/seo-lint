import type { Finding } from "../core/finding.js";
import type { CrawlData } from "../crawl/types.js";
import { L } from "../core/i18n.js";

export interface InternalLinkPage {
  url: string;
  title: string;
  inbound: number;
  outbound: number;
  orphan: boolean;
}

export interface InternalLinkOpportunity {
  sourceUrl: string;
  targetUrl: string;
  score: number;
  reason: string;
}

export interface InternalLinkReport {
  pages: InternalLinkPage[];
  orphanPages: string[];
  opportunities: InternalLinkOpportunity[];
}

const stopWords = new Set(["https", "www", "com", "html", "the", "and", "ile", "için", "bir", "ve", "de", "da"]);
const tokens = (value: string) => new Set(value.toLocaleLowerCase("tr").replace(/https?:\/\//g, " ").split(/[^a-z0-9çğıöşü]+/i).filter((token) => token.length > 2 && !stopWords.has(token)));

export function buildInternalLinkReport(ctx: CrawlData): InternalLinkReport {
  const inbound = new Map<string, number>();
  for (const page of ctx.pages) for (const target of page.internalLinks) inbound.set(target, (inbound.get(target) ?? 0) + 1);
  const pages = ctx.pages.map((page) => ({ url: page.url, title: page.title, inbound: inbound.get(page.url) ?? 0, outbound: page.internalLinks.length, orphan: (inbound.get(page.url) ?? 0) === 0 && page.url !== ctx.startUrl }));
  const opportunities: InternalLinkOpportunity[] = [];
  for (const target of pages.filter((page) => page.orphan || page.inbound < 2)) {
    const targetTokens = tokens(`${target.url} ${target.title}`);
    for (const source of ctx.pages) {
      if (source.url === target.url || source.internalLinks.includes(target.url)) continue;
      const shared = [...tokens(`${source.url} ${source.title}`)].filter((token) => targetTokens.has(token)).length;
      if (shared === 0) continue;
      opportunities.push({ sourceUrl: source.url, targetUrl: target.url, score: shared, reason: `${shared} ortak konu terimi; ${target.orphan ? "orphan hedef" : "zayıf inbound link"}` });
    }
  }
  opportunities.sort((a, b) => b.score - a.score || a.targetUrl.localeCompare(b.targetUrl));
  return { pages, orphanPages: pages.filter((page) => page.orphan).map((page) => page.url), opportunities: opportunities.slice(0, 100) };
}

export function internalLinkFindings(report: InternalLinkReport): Finding[] {
  if (report.orphanPages.length === 0) return [];
  return [{
    id: "deep/internal-links/orphan-pages",
    title: L(`${report.orphanPages.length} sayfa iç link ağında orphan görünüyor`, `${report.orphanPages.length} pages appear orphaned in the internal link graph`),
    category: "Crawlability",
    severity: report.orphanPages.length > 5 ? "medium" : "low",
    evidence: report.orphanPages.slice(0, 10).join("\n"),
    remediation: L("İlgili içeriklerden bu sayfalara bağlamsal iç linkler ekleyin; önerilen kaynak/hedef çiftlerini Internal Link API’sinden kullanın.", "Add contextual internal links to these pages from related content; use the suggested source/target pairs from the Internal Link API."),
  }];
}
