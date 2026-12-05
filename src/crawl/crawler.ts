import { parse, type HTMLElement } from "node-html-parser";
import type { CrawlData, CrawledPage, RedirectHop } from "./types.js";
import { guardedFetch } from "../net/guard.js";

const UA = "seo-lint/0.1 (+seo-audit-bot)";

export interface CrawlOptions {
  maxPages: number;
  /** false ise sadece ana sayfa + robots/sitemap/llms çekilir (cross-page no-op). */
  crawlEnabled: boolean;
  /** Eşzamanlı istek sayısı (kibar). */
  concurrency: number;
  /** Batch'ler arası bekleme (ms). */
  delayMs: number;
  perRequestTimeoutMs: number;
}

export const DEFAULT_CRAWL: CrawlOptions = {
  maxPages: 30,
  crawlEnabled: true,
  concurrency: 3,
  delayMs: 250,
  perRequestTimeoutMs: 12000,
};

const NON_HTML_EXT =
  /\.(pdf|jpe?g|png|gif|webp|avif|svg|ico|css|js|mjs|json|xml|zip|gz|mp4|webm|mp3|woff2?|ttf|eot|txt|csv|doc[x]?|xls[x]?)(\?|#|$)/i;

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Hash'i at, kök dışında sondaki slash'ı normalize et. */
function originOf(u: string): string {
  try {
    return new URL(u).origin;
  } catch {
    return "";
  }
}

export function normalizeUrl(raw: string, base?: string): string | null {
  try {
    const u = new URL(raw, base);
    u.hash = "";
    // Trailing slash normalize (kök hariç)
    if (u.pathname.length > 1 && u.pathname.endsWith("/")) {
      u.pathname = u.pathname.replace(/\/+$/, "");
    }
    u.hostname = u.hostname.toLowerCase();
    return u.toString();
  } catch {
    return null;
  }
}

async function fetchRaw(
  url: string,
  method: "GET" | "HEAD",
  redirect: "follow" | "manual",
  timeoutMs: number,
): Promise<Response | null> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    return await guardedFetch(url, {
      method,
      redirect,
      signal: ac.signal,
      headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml,*/*" },
    });
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

/** Yönlendirmeleri manuel takip ederek nihai sayfa + zincir döndür. */
async function fetchWithChain(
  url: string,
  timeoutMs: number,
  maxHops = 8,
): Promise<{ finalUrl: string; status: number; chain: RedirectHop[]; body: string; headers: Record<string, string> } | null> {
  let current = url;
  const chain: RedirectHop[] = [];
  for (let hop = 0; hop <= maxHops; hop++) {
    const res = await fetchRaw(current, "GET", "manual", timeoutMs);
    if (!res) return null;
    const status = res.status;
    if (status >= 300 && status < 400) {
      const loc = res.headers.get("location");
      if (!loc) {
        const body = await res.text().catch(() => "");
        return { finalUrl: current, status, chain, body, headers: headerMap(res) };
      }
      chain.push({ url: current, status, location: loc });
      const next = normalizeUrl(loc, current);
      if (!next) return { finalUrl: current, status, chain, body: "", headers: headerMap(res) };
      current = next;
      continue;
    }
    const body = await res.text().catch(() => "");
    return { finalUrl: res.url || current, status, chain, body, headers: headerMap(res) };
  }
  return { finalUrl: current, status: 310, chain, body: "", headers: {} };
}

function headerMap(res: Response): Record<string, string> {
  const h: Record<string, string> = {};
  res.headers.forEach((v, k) => (h[k.toLowerCase()] = v));
  return h;
}

function textWordCount(html: string): number {
  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  const words = stripped.split(/\s+/).filter((w) => w.length > 1 && /[\p{L}\p{N}]/u.test(w));
  return words.length;
}

/** Ayrıştırılmış kökten sayfa metadata çıkar. */
export function extractPageData(
  root: HTMLElement,
  html: string,
  origin: string,
  pageUrl: string,
): Pick<
  CrawledPage,
  "title" | "metaDescription" | "h1s" | "wordCount" | "canonical" | "bytes" | "internalLinks" | "externalLinks"
> {
  const title = (root.querySelector("head title") || root.querySelector("title"))?.text?.trim() ?? "";
  const metaDescription =
    root.querySelector('meta[name="description"]')?.getAttribute("content")?.trim() ?? "";
  const h1s = root.querySelectorAll("h1").map((h) => h.text.trim());
  const canonicalRaw = root.querySelector('link[rel="canonical"]')?.getAttribute("href")?.trim() || null;
  const canonical = canonicalRaw ? normalizeUrl(canonicalRaw, pageUrl) : null;

  const internal = new Set<string>();
  const external = new Set<string>();
  for (const a of root.querySelectorAll("a[href]")) {
    const href = (a.getAttribute("href") || "").trim();
    if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("javascript:"))
      continue;
    const abs = normalizeUrl(href, pageUrl);
    if (!abs) continue;
    if (NON_HTML_EXT.test(abs)) {
      // yine de dış/aynı origin sayımına dahil etmeyelim (asset)
      continue;
    }
    try {
      const u = new URL(abs);
      if (u.origin === origin) internal.add(abs);
      else if (u.protocol === "http:" || u.protocol === "https:") external.add(abs);
    } catch {
      /* atla */
    }
  }

  return {
    title,
    metaDescription,
    h1s,
    wordCount: textWordCount(html),
    canonical,
    bytes: Buffer.byteLength(html, "utf8"),
    internalLinks: [...internal],
    externalLinks: [...external],
  };
}

function buildPage(
  requestedUrl: string,
  fetched: { finalUrl: string; status: number; chain: RedirectHop[]; body: string; headers: Record<string, string> },
  origin: string,
): CrawledPage {
  const root = parse(fetched.body, { comment: false });
  const data = extractPageData(root, fetched.body, origin, fetched.finalUrl || requestedUrl);
  return {
    url: requestedUrl,
    finalUrl: fetched.finalUrl,
    status: fetched.status,
    ok: fetched.status >= 200 && fetched.status < 300,
    html: fetched.body,
    root,
    headers: fetched.headers,
    redirectChain: fetched.chain,
    ...data,
  };
}

async function fetchSitemapUrls(origin: string, timeoutMs: number): Promise<{ found: boolean; urls: string[] }> {
  const first = await fetchRaw(origin + "/sitemap.xml", "GET", "follow", timeoutMs);
  if (!first || first.status >= 400) return { found: false, urls: [] };
  const body = await first.text().catch(() => "");
  const locs = [...body.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1]);
  const isIndex = /<sitemapindex/i.test(body);
  const urls = new Set<string>();
  if (isIndex) {
    // child sitemap'leri çek (kapalı: en fazla 5)
    for (const child of locs.slice(0, 5)) {
      const r = await fetchRaw(child, "GET", "follow", timeoutMs);
      if (!r || r.status >= 400) continue;
      const cb = await r.text().catch(() => "");
      for (const m of cb.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)) {
        const n = normalizeUrl(m[1]);
        if (n) urls.add(n);
      }
    }
  } else {
    for (const l of locs) {
      const n = normalizeUrl(l);
      if (n) urls.add(n);
    }
  }
  return { found: true, urls: [...urls] };
}

/**
 * Ana sayfadan başlayarak aynı-origin BFS taraması yapar (kibar, kapalı, non-destructive).
 * `primary`: engine'in zaten çektiği ana sayfa yanıtı (çift fetch'i önlemek için).
 */
export async function crawlSite(
  primary: { status: number; finalUrl: string; body: string; headers: Record<string, string> },
  opts: CrawlOptions,
): Promise<CrawlData> {
  const origin = (() => {
    try {
      return new URL(primary.finalUrl).origin;
    } catch {
      return primary.finalUrl;
    }
  })();
  const startUrl = normalizeUrl(primary.finalUrl) || primary.finalUrl;

  const pages: CrawledPage[] = [];
  const pagesByUrl = new Map<string, CrawledPage>();
  const visited = new Set<string>();

  // Ana sayfayı zaten çekilmiş yanıttan kur (redirect zinciri bilinmiyor → []).
  const homeRoot = parse(primary.body, { comment: false });
  const homeData = extractPageData(homeRoot, primary.body, origin, startUrl);
  const home: CrawledPage = {
    url: startUrl,
    finalUrl: primary.finalUrl,
    status: primary.status,
    ok: primary.status >= 200 && primary.status < 300,
    html: primary.body,
    root: homeRoot,
    headers: primary.headers,
    redirectChain: [],
    ...homeData,
  };
  pages.push(home);
  pagesByUrl.set(startUrl, home);
  visited.add(startUrl);

  let truncated = false;
  const queue: string[] = opts.crawlEnabled ? home.internalLinks.filter((u) => !visited.has(u)) : [];
  for (const u of queue) visited.add(u);

  if (opts.crawlEnabled) {
    const pending = [...queue];
    while (pending.length > 0 && pages.length < opts.maxPages) {
      const batch = pending.splice(0, opts.concurrency);
      const results = await Promise.all(
        batch.map(async (u) => {
          const fetched = await fetchWithChain(u, opts.perRequestTimeoutMs);
          return { u, fetched };
        }),
      );
      for (const { u, fetched } of results) {
        if (pages.length >= opts.maxPages) {
          truncated = true;
          break;
        }
        if (!fetched) continue;
        if (originOf(fetched.finalUrl) !== origin) continue; // dışarı yönlenen (/go/... 302) adres: başka sitenin sayfası, bizim değil
        const ct = (fetched.headers["content-type"] || "").toLowerCase();
        if (ct && !ct.includes("html") && !ct.includes("xml") && fetched.body.length > 0 && !/<html/i.test(fetched.body))
          continue;
        const page = buildPage(u, fetched, origin);
        pages.push(page);
        pagesByUrl.set(u, page);
        // Yeni iç linkleri kuyruğa ekle
        for (const link of page.internalLinks) {
          if (!visited.has(link)) {
            visited.add(link);
            pending.push(link);
          }
        }
      }
      if (pending.length > 0 && pages.length < opts.maxPages) await sleep(opts.delayMs);
    }
    if (pending.length > 0 && pages.length >= opts.maxPages) truncated = true;
  }

  // robots / sitemap / llms.txt (crawl kapalı olsa bile ucuz sinyaller)
  const [robotsRes, sitemap, llmsRes] = await Promise.all([
    fetchRaw(origin + "/robots.txt", "GET", "follow", opts.perRequestTimeoutMs),
    fetchSitemapUrls(origin, opts.perRequestTimeoutMs),
    fetchRaw(origin + "/llms.txt", "GET", "follow", opts.perRequestTimeoutMs),
  ]);
  const robotsBody = robotsRes && robotsRes.status < 400 ? await robotsRes.text().catch(() => null) : null;
  const llmsTxt =
    llmsRes && llmsRes.status < 400 ? { status: llmsRes.status, body: await llmsRes.text().catch(() => "") } : null;

  const probe = async (url: string): Promise<number | null> => {
    let res = await fetchRaw(url, "HEAD", "follow", 8000);
    // HEAD desteği bozuk sunucular 404/405 dönebilir; hata kodunu GET ile teyit et.
    if (!res || res.status >= 400) res = await fetchRaw(url, "GET", "follow", 8000);
    return res ? res.status : null;
  };
  const resolveChain = async (url: string) => {
    const r = await fetchWithChain(url, 8000);
    if (!r) return null;
    return { finalUrl: r.finalUrl, status: r.status, chain: r.chain };
  };

  return {
    origin,
    startUrl,
    pages,
    pagesByUrl,
    sitemapUrls: sitemap.urls,
    sitemapFound: sitemap.found,
    robotsBody,
    llmsTxt,
    maxPages: opts.maxPages,
    crawlEnabled: opts.crawlEnabled,
    truncated,
    probe,
    resolveChain,
  };
}
