import type { LiveRule } from "../core/rule.js";
import type { Finding } from "../core/finding.js";
import { L } from "../core/i18n.js";

/**
 * robots.txt & sitemap.xml çekme + doğrulama, HTTPS/redirect kontrolü.
 */
export const crawlRule: LiveRule = {
  kind: "live",
  id: "live/crawl",
  title: "robots.txt / sitemap.xml / HTTPS",
  category: "Crawlability",
  async run(ctx): Promise<Finding[]> {
    const findings: Finding[] = [];

    // HTTPS
    if (ctx.finalUrl.startsWith("http://")) {
      findings.push({
        id: "live/crawl/no-https",
        title: L("Site HTTPS değil", "Site is not served over HTTPS"),
        category: "Crawlability",
        severity: "critical",
        evidence: L(`Son URL: ${ctx.finalUrl}`, `Final URL: ${ctx.finalUrl}`),
        remediation: L("TLS zorunlu; HTTP'yi HTTPS'e 301 yönlendirin. Google HTTPS'i sıralama sinyali sayar.", "TLS is mandatory; 301-redirect HTTP to HTTPS. Google treats HTTPS as a ranking signal."),
      });
    }

    // robots.txt
    const robots = await ctx.fetchText("/robots.txt");
    if (!robots || robots.status >= 400) {
      findings.push({
        id: "live/crawl/no-robots",
        title: L("robots.txt yok (404/erişilemiyor)", "robots.txt missing (404/unreachable)"),
        category: "Crawlability",
        severity: "medium",
        evidence: robots ? `HTTP ${robots.status}` : L("İstek başarısız", "Request failed"),
        remediation: L("En azından sitemap referansı içeren bir /robots.txt yayınlayın.", "Publish a /robots.txt that at least references your sitemap."),
      });
    } else {
      const body = robots.body;
      // Prod'da her şeyi bloklama kazası
      const disallowAll = /^\s*disallow:\s*\/\s*$/im.test(body) && !/^\s*allow:/im.test(body);
      if (disallowAll) {
        findings.push({
          id: "live/crawl/robots-blocks-all",
          title: L("robots.txt tüm siteyi taramaya kapatıyor (Disallow: /)", "robots.txt blocks the entire site from crawling (Disallow: /)"),
          category: "Crawlability",
          severity: "critical",
          evidence: body.slice(0, 200),
          remediation: L("Prod sitesi indekslenecekse `Disallow: /` kaldırın; bu genelde staging kazasıdır.", "If the production site should be indexed, remove `Disallow: /`; this is usually a staging leftover."),
        });
      }
      if (!/sitemap:/i.test(body)) {
        findings.push({
          id: "live/crawl/robots-no-sitemap",
          title: L("robots.txt içinde Sitemap satırı yok", "robots.txt has no Sitemap line"),
          category: "Crawlability",
          severity: "low",
          evidence: body.slice(0, 150),
          remediation: L("robots.txt'e `Sitemap: https://alan-adi/sitemap.xml` ekleyin.", "Add `Sitemap: https://your-domain/sitemap.xml` to robots.txt."),
        });
      }
    }

    // sitemap.xml
    const sitemap = await ctx.fetchText("/sitemap.xml");
    if (!sitemap || sitemap.status >= 400) {
      findings.push({
        id: "live/crawl/no-sitemap",
        title: L("sitemap.xml yok (404/erişilemiyor)", "sitemap.xml missing (404/unreachable)"),
        category: "Crawlability",
        severity: "medium",
        evidence: sitemap ? `HTTP ${sitemap.status}` : L("İstek başarısız", "Request failed"),
        remediation: L("XML sitemap yayınlayın; Next.js'te app/sitemap.ts kullanabilirsiniz.", "Publish an XML sitemap; in Next.js you can use app/sitemap.ts."),
      });
    } else {
      const b = sitemap.body.trim();
      const looksXml = b.startsWith("<?xml") || b.includes("<urlset") || b.includes("<sitemapindex");
      const hasUrls = /<loc>\s*https?:\/\//i.test(b);
      if (!looksXml) {
        findings.push({
          id: "live/crawl/sitemap-invalid",
          title: L("sitemap.xml geçerli XML değil", "sitemap.xml is not valid XML"),
          category: "Crawlability",
          severity: "high",
          evidence: b.slice(0, 120),
          remediation: L("sitemap.xml geçerli <urlset>/<sitemapindex> XML dönmeli; muhtemelen HTML/hata sayfası dönüyor.", "sitemap.xml must return valid <urlset>/<sitemapindex> XML; it is probably returning an HTML/error page."),
        });
      } else if (!hasUrls) {
        findings.push({
          id: "live/crawl/sitemap-empty",
          title: L("sitemap.xml boş (hiç <loc> yok)", "sitemap.xml is empty (no <loc> entries)"),
          category: "Crawlability",
          severity: "medium",
          evidence: b.slice(0, 150),
          remediation: L("Sitemap'e gerçek sayfa URL'lerini ekleyin.", "Add your real page URLs to the sitemap."),
        });
      }
    }

    return findings;
  },
};
