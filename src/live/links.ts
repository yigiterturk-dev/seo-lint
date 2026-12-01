import type { LiveRule } from "../core/rule.js";
import type { Finding } from "../core/finding.js";
import { L } from "../core/i18n.js";

/**
 * İç bağlantı örneklemesi + kırık link kontrolü (küçük örnek, düşük yoğunluk).
 * En fazla 8 iç linki prob eder.
 */
export const linksRule: LiveRule = {
  kind: "live",
  id: "live/links",
  title: "İç bağlantı & kırık link örneklemesi",
  category: "Crawlability",
  async run(ctx): Promise<Finding[]> {
    const findings: Finding[] = [];
    const origin = (() => {
      try {
        return new URL(ctx.finalUrl).origin;
      } catch {
        return "";
      }
    })();
    if (!origin) return findings;

    const anchors = ctx.root.querySelectorAll("a[href]");
    if (anchors.length === 0) {
      findings.push({
        id: "live/links/no-links",
        title: L("Sayfada hiç <a href> yok", "Page has no <a href> links"),
        category: "Crawlability",
        severity: "medium",
        evidence: L("Hiç bağlantı bulunamadı — tarama derinliği ve iç link akışı zayıf.", "No links found; crawl depth and internal link flow are weak."),
        remediation: L("İç bağlantılar ekleyin; arama motorları site keşfini linklerle yapar.", "Add internal links; search engines discover your site through links."),
      });
      return findings;
    }

    // Boş / '#' href sayısı
    let emptyHref = 0;
    const internal = new Set<string>();
    for (const a of anchors) {
      const href = (a.getAttribute("href") || "").trim();
      if (!href || href === "#" || href.startsWith("javascript:")) {
        emptyHref++;
        continue;
      }
      if (href.startsWith("http") && !href.startsWith(origin)) continue; // dış link
      if (href.startsWith("mailto:") || href.startsWith("tel:")) continue;
      const abs = href.startsWith("http") ? href : origin + (href.startsWith("/") ? href : "/" + href);
      internal.add(abs.split("#")[0]);
    }

    if (emptyHref > 3) {
      findings.push({
        id: "live/links/empty-href",
        title: L(`${emptyHref} adet boş/# bağlantı`, `${emptyHref} empty/# links`),
        category: "Crawlability",
        severity: "low",
        evidence: L(`href="#" veya boş href sayısı: ${emptyHref}`, `Links with href="#" or empty href: ${emptyHref}`),
        remediation: L("Gezinme için gerçek href verin; boş href tarama ve erişilebilirliği bozar.", "Use real hrefs for navigation; empty hrefs hurt crawling and accessibility."),
      });
    }

    // En fazla 8 iç linki prob et
    const sample = [...internal].slice(0, 8);
    const broken: string[] = [];
    await Promise.all(
      sample.map(async (u) => {
        const status = await ctx.probe(u);
        if (status !== null && status >= 400) broken.push(`${status} ${u}`);
      }),
    );
    if (broken.length > 0) {
      findings.push({
        id: "live/links/broken",
        title: L(`${broken.length} kırık iç bağlantı (örneklemede)`, `${broken.length} broken internal links (in sample)`),
        category: "Crawlability",
        severity: "high",
        evidence: broken.slice(0, 6).join("\n"),
        remediation: L("4xx/5xx dönen iç linkleri düzeltin ya da kaldırın; tarama bütçesi ve UX kaybı.", "Fix or remove internal links returning 4xx/5xx; they waste crawl budget and hurt UX."),
      });
    }

    return findings;
  },
};
