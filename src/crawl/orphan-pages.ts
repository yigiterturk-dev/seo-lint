import type { Finding } from "../core/finding.js";
import type { CrawlRule } from "./types.js";
import { L } from "../core/i18n.js";

/**
 * Orphan sayfalar:
 *  - sitemap'te var ama hiçbir taranan sayfadan link YOK (izole),
 *  - tarandı/linklendi ama sitemap'te YOK (kapsam boşluğu).
 */
export const orphanPagesRule: CrawlRule = {
  kind: "crawl",
  id: "crawl/orphan-pages",
  title: "Orphan sayfalar (link ↔ sitemap tutarsızlığı)",
  category: "Crawlability",
  run(ctx): Finding[] {
    const findings: Finding[] = [];

    // Tüm iç link hedefleri (herhangi bir sayfadan linklenen)
    const linked = new Set<string>();
    for (const p of ctx.pages) for (const l of p.internalLinks) linked.add(l);

    const crawled = new Set(ctx.pages.map((p) => p.url));
    const sitemapSet = new Set(ctx.sitemapUrls);

    // Truncated crawl never saw most pages, so "not linked from any page" would be a false positive.
    if (ctx.sitemapFound && sitemapSet.size > 0 && !ctx.truncated) {
      // sitemap'te var ama hiçbir yerden linklenmemiş (ve start sayfa değil)
      const orphaned = ctx.sitemapUrls.filter((u) => !linked.has(u) && u !== ctx.startUrl);
      if (orphaned.length > 0) {
        findings.push({
          id: "crawl/orphan-pages/sitemap-unlinked",
          title: L(`${orphaned.length} sitemap URL'i hiçbir sayfadan linklenmiyor (orphan)`, `${orphaned.length} sitemap URLs not linked from any page (orphan)`),
          category: "Crawlability",
          severity: "medium",
          evidence: orphaned.slice(0, 10).join("\n"),
          remediation:
            L("Orphan sayfalara iç link verin (menü, ilgili içerik, breadcrumb). Sadece sitemap'te olmak keşif ve otoritenin akması için yeterli değil.", "Add internal links to orphan pages (menu, related content, breadcrumb). Being in the sitemap alone is not enough for discovery and authority flow."),
          params: { count: orphaned.length },
        });
      }
    }

    // Tarandı ama sitemap'te yok
    if (ctx.sitemapFound && sitemapSet.size > 0) {
      const notInSitemap = [...crawled].filter((u) => !sitemapSet.has(u));
      if (notInSitemap.length > 0) {
        findings.push({
          id: "crawl/orphan-pages/not-in-sitemap",
          title: L(`${notInSitemap.length} taranan sayfa sitemap'te yok`, `${notInSitemap.length} crawled pages are missing from the sitemap`),
          category: "Crawlability",
          severity: "low",
          evidence: notInSitemap.slice(0, 10).join("\n"),
          remediation:
            L("İndekslenmesi istenen sayfaları sitemap.xml'e ekleyin; eksik olanlar taramada gecikebilir.", "Add pages you want indexed to sitemap.xml; missing ones may be crawled late."),
        });
      }
    }

    return findings;
  },
};
