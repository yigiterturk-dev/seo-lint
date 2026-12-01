import type { HTMLElement } from "node-html-parser";
import type { Finding, Category } from "../core/finding.js";

/** Yönlendirme zincirindeki tek bir hop. */
export interface RedirectHop {
  url: string;
  status: number;
  location: string;
}

/** Taranan tek bir sayfanın normalize edilmiş verisi. */
export interface CrawledPage {
  /** İstenen (normalize) URL. */
  url: string;
  /** Yönlendirmeler sonrası nihai URL. */
  finalUrl: string;
  /** Nihai HTTP durum kodu. */
  status: number;
  ok: boolean;
  /** Ham HTML gövdesi. */
  html: string;
  /** Ayrıştırılmış DOM. */
  root: HTMLElement;
  headers: Record<string, string>;
  /** Yönlendirme hop'ları (varsa). */
  redirectChain: RedirectHop[];
  title: string;
  metaDescription: string;
  h1s: string[];
  wordCount: number;
  /** Mutlak canonical URL ya da null. */
  canonical: string | null;
  bytes: number;
  /** Aynı origin altındaki iç bağlantılar (mutlak, hash'siz). */
  internalLinks: string[];
  /** Dış bağlantılar (mutlak). */
  externalLinks: string[];
}

/** Crawl kurallarına verilen bağlam: tüm taranmış site. */
export interface CrawlData {
  origin: string;
  startUrl: string;
  pages: CrawledPage[];
  pagesByUrl: Map<string, CrawledPage>;
  /** sitemap.xml (+ index) içinden çıkarılan <loc> URL'leri. */
  sitemapUrls: string[];
  sitemapFound: boolean;
  robotsBody: string | null;
  /** /llms.txt yanıtı (GEO sinyali). */
  llmsTxt: { status: number; body: string } | null;
  maxPages: number;
  crawlEnabled: boolean;
  /** Sayfa üst sınırına ulaşıldı mı (daha fazla link vardı). */
  truncated: boolean;
  /** Tek URL için nihai HTTP durumu (HEAD→GET), kırık link kontrolü. */
  probe(url: string): Promise<number | null>;
  /** Yönlendirmeleri manuel takip ederek nihai URL + zincir. */
  resolveChain(url: string): Promise<{ finalUrl: string; status: number; chain: RedirectHop[] } | null>;
}

export interface CrawlRule {
  kind: "crawl";
  id: string;
  title: string;
  category: Category;
  run(ctx: CrawlData): Promise<Finding[]> | Finding[];
}
