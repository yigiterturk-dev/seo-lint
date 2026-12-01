import type { Finding } from "../core/finding.js";
import type { CrawlRule } from "./types.js";
import { L } from "../core/i18n.js";

const MAX_STALE_PROBE = 20;

/**
 * Sitemap kapsam analizi: sitemap URL'lerinin ne kadarı gerçekten tarandı,
 * ve sitemap'te 4xx/5xx dönen bayat (stale) girişler var mı.
 */
export const sitemapCoverageRule: CrawlRule = {
  kind: "crawl",
  id: "crawl/sitemap-coverage",
  title: "Sitemap kapsamı & bayat girişler",
  category: "Crawlability",
  async run(ctx): Promise<Finding[]> {
    const findings: Finding[] = [];
    if (!ctx.sitemapFound || ctx.sitemapUrls.length === 0) return findings;

    const crawled = new Set(ctx.pages.map((p) => p.url));
    const coveredCount = ctx.sitemapUrls.filter((u) => crawled.has(u)).length;

    // Bayat/kırık sitemap girişlerini örnekle (henüz taranmamış olanları)
    const notCrawled = ctx.sitemapUrls.filter((u) => !crawled.has(u)).slice(0, MAX_STALE_PROBE);
    const stale: string[] = [];
    await Promise.all(
      notCrawled.map(async (u) => {
        const status = await ctx.probe(u);
        if (status !== null && status >= 400) stale.push(`${status} ${u}`);
      }),
    );

    if (stale.length > 0) {
      findings.push({
        id: "crawl/sitemap-coverage/stale",
        title: L(`${stale.length} sitemap URL'i 4xx/5xx dönüyor (bayat giriş)`, `${stale.length} sitemap URLs return 4xx/5xx (stale entries)`),
        category: "Crawlability",
        severity: "high",
        evidence: stale.slice(0, 10).join("\n"),
        remediation:
          L("Sitemap yalnızca canlı, indekslenebilir (200) URL'ler içermeli. Ölü girişleri kaldırın; tarama bütçesini boşa harcar.", "The sitemap should list only live, indexable (200) URLs. Remove dead entries; they waste crawl budget."),
      });
    }

    // Bilgi: kapsam özeti
    findings.push({
      id: "crawl/sitemap-coverage/summary",
      title: L(`Sitemap: ${ctx.sitemapUrls.length} URL, ${coveredCount} tanesi taramada doğrulandı`, `Sitemap: ${ctx.sitemapUrls.length} URLs, ${coveredCount} verified in crawl`),
      category: "Crawlability",
      severity: "info",
      evidence: L(`Sitemap URL: ${ctx.sitemapUrls.length}\nTaranan & doğrulanan: ${coveredCount}\nÖrneklenen stale probe: ${notCrawled.length}`, `Sitemap URLs: ${ctx.sitemapUrls.length}\nCrawled & verified: ${coveredCount}\nStale probes sampled: ${notCrawled.length}`),
      remediation:
        L("Bilgi amaçlı. Tam kapsam denetimi için --max-pages değerini artırarak daha fazla sayfa tarayın.", "Informational. For full coverage, crawl more pages by raising --max-pages."),
    });

    return findings;
  },
};
