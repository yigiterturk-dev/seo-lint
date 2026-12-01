import { parse, type HTMLElement } from "node-html-parser";
import type { LiveContext } from "../src/core/rule.js";
import type { CrawlData, CrawledPage } from "../src/crawl/types.js";
import { extractPageData } from "../src/crawl/crawler.js";

export function makeLiveCtx(
  html: string,
  overrides: Partial<LiveContext> = {},
): LiveContext {
  const root: HTMLElement = parse(html, { lowerCaseTagName: true, comment: false });
  return {
    projectName: "test",
    url: "https://example.com",
    status: 200,
    finalUrl: "https://example.com/",
    html,
    root,
    headers: {},
    async fetchText() {
      return null;
    },
    async probe() {
      return 200;
    },
    ...overrides,
  };
}

const GOOD_PAGE = `<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Emlak Akıllı — Türkiye Emlak Bilgi Platformu</title>
  <meta name="description" content="Türkiye genelinde emlak fiyatları, bölge analizleri ve yatırım bilgisi. Güncel veriye dayalı emlak kararları için tek adres.">
  <link rel="canonical" href="https://example.com/">
  <link rel="icon" href="/favicon.ico">
  <meta property="og:title" content="Emlak Akıllı">
  <meta property="og:description" content="Türkiye emlak bilgi platformu">
  <meta property="og:image" content="https://example.com/og.png">
  <meta name="twitter:card" content="summary_large_image">
  <script type="application/ld+json">
  {"@context":"https://schema.org","@type":"Organization","name":"Emlak Akıllı"}
  </script>
</head>
<body>
  <h1>Emlak Akıllı</h1>
  <h2>Bölgeler</h2>
  <h3>İstanbul</h3>
  <img src="/a.jpg" alt="İstanbul manzarası" width="800" height="600">
  <a href="/hakkinda">Hakkında</a>
  <a href="/iletisim">İletişim</a>
</body>
</html>`;

const BAD_PAGE = `<!doctype html>
<html>
<head>
  <meta name="robots" content="noindex, nofollow">
  <script src="/blocking.js"></script>
</head>
<body>
  <h2>Alt başlık ama H1 yok</h2>
  <h4>Seviye atlandı</h4>
  <h1>Birinci</h1>
  <h1>İkinci H1</h1>
  <img src="/a.jpg">
  <img src="/b.jpg">
</body>
</html>`;

export const fixtures = { GOOD_PAGE, BAD_PAGE };

/** Tek bir sahte taranmış sayfa kurar (html + url). */
export function makePage(url: string, html: string, overrides: Partial<CrawledPage> = {}): CrawledPage {
  const root: HTMLElement = parse(html, { lowerCaseTagName: true, comment: false });
  const origin = new URL(url).origin;
  const data = extractPageData(root, html, origin, url);
  return {
    url,
    finalUrl: url,
    status: 200,
    ok: true,
    html,
    root,
    headers: {},
    redirectChain: [],
    ...data,
    ...overrides,
  };
}

/** Bellek içi CrawlData — crawl kural testleri için. */
export function makeCrawlData(pages: CrawledPage[], overrides: Partial<CrawlData> = {}): CrawlData {
  const origin = pages.length ? new URL(pages[0].url).origin : "https://example.com";
  const pagesByUrl = new Map(pages.map((p) => [p.url, p]));
  return {
    origin,
    startUrl: pages[0]?.url ?? origin + "/",
    pages,
    pagesByUrl,
    sitemapUrls: [],
    sitemapFound: false,
    robotsBody: null,
    llmsTxt: null,
    maxPages: 30,
    crawlEnabled: true,
    truncated: false,
    async probe() {
      return 200;
    },
    async resolveChain(u: string) {
      return { finalUrl: u, status: 200, chain: [] };
    },
    ...overrides,
  };
}
