import { parse, type HTMLElement } from "node-html-parser";
import type { Finding } from "../core/finding.js";
import type { LiveContext } from "../core/rule.js";
import { liveRules } from "../live/index.js";
import { crawlRules } from "../crawl/index.js";
import { crawlSite, DEFAULT_CRAWL, type CrawlOptions } from "../crawl/crawler.js";
import { scoreDeep, type DeepScore } from "./buckets.js";
import { collectPsi, psiFindings, type PsiOutcome } from "./psi.js";
import {
  analyzeServerHeaders,
  measureResponseTime,
  checkHttpsUpgrade,
  pageHasMixedContent,
} from "./server.js";
import { collectCoverage, coverageFindings, type DeepCoverage } from "./aggregate.js";
import { analyzeBacklinks, backlinkFindings, type BacklinkResult } from "./backlinks.js";
import { buildInternalLinkReport, internalLinkFindings, type InternalLinkReport } from "./internal-links.js";
import { collectEntityReport, type EntityReport } from "./entity.js";
import { collectGeoReport, type GeoReport } from "./geo.js";
import { authorityReportFor, type AuthorityReport } from "./authority.js";
import { guardedFetch } from "../net/guard.js";
import { localizeFindings, withLang, L } from "../core/i18n.js";

const UA = "seo-lint/0.1 (+seo-audit-bot)";

export interface DeepOptions {
  maxPages: number;
  lang: "tr" | "en";
  psiApiKey?: string;
  /** false → PSI + backlink dış çağrılarını atla (hızlı/çevrimdışı). */
  external: boolean;
}

export interface DeepReport {
  tool: "seo-lint";
  mode: "deep";
  version: string;
  generatedAt: string;
  lang: "tr" | "en";
  target: {
    url: string;
    finalUrl: string;
    origin: string;
    status: number;
    responseMs: number | null;
  };
  crawl: {
    pages: number;
    maxPages: number;
    truncated: boolean;
    sitemapFound: boolean;
    sitemapUrls: number;
    robotsFound: boolean;
  };
  score: DeepScore;
  psi: PsiOutcome | null;
  backlinks: BacklinkResult;
  coverage: DeepCoverage;
  internalLinks: InternalLinkReport;
  entity: EntityReport;
  geo: GeoReport;
  authority: AuthorityReport;
  findings: Finding[];
}

async function fetchTimed(url: string, timeoutMs = 15000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  const started = Date.now();
  try {
    const res = await guardedFetch(url, {
      redirect: "follow",
      signal: ac.signal,
      headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml" },
    });
    const body = await res.text();
    const headers: Record<string, string> = {};
    res.headers.forEach((v, k) => (headers[k.toLowerCase()] = v));
    return { status: res.status, finalUrl: res.url || url, body, headers, ms: Date.now() - started };
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

function safeRun(fn: () => Finding[] | Promise<Finding[]>, id: string): Promise<Finding[]> {
  return Promise.resolve()
    .then(fn)
    .catch((err) => [
      {
        id: "deep/rule-error",
        title: L(`Kural çalışmadı: ${id}`, `Rule failed: ${id}`),
        category: "Crawlability" as const,
        severity: "info" as const,
        evidence: String(err),
        remediation: L("Kural içi hata; diğer bulgular geçerli.", "Internal rule error; other findings are still valid."),
      },
    ]);
}

/** Tek URL için tam DERİN denetim: canlı + crawl + PSI + sunucu + kapsam + backlink. */
export function runDeepAudit(url: string, opts: DeepOptions): Promise<DeepReport> {
  return withLang(opts.lang, () => runDeepAuditInLang(url, opts));
}

async function runDeepAuditInLang(url: string, opts: DeepOptions): Promise<DeepReport> {
  const u = new URL(url);
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    throw new Error(`Desteklenmeyen protokol: ${u.protocol}`);
  }

  const primary = await fetchTimed(url);
  if (!primary) throw new Error(L(`Site çekilemedi (zaman aşımı, ağ ya da özel adres): ${url}`, `Could not fetch site (timeout, network, or private address): ${url}`));

  const root: HTMLElement = parse(primary.body, { lowerCaseTagName: true, comment: false });
  const origin = (() => {
    try {
      return new URL(primary.finalUrl).origin;
    } catch {
      return u.origin;
    }
  })();

  // ── Canlı (tek sayfa) kurallar ────────────────────────────────────────────
  const ctx: LiveContext = {
    projectName: u.hostname,
    url,
    status: primary.status,
    finalUrl: primary.finalUrl,
    html: primary.body,
    root,
    headers: primary.headers,
    async fetchText(pathOrUrl: string) {
      const full = pathOrUrl.startsWith("http") ? pathOrUrl : origin + pathOrUrl;
      const r = await fetchTimed(full);
      return r ? { status: r.status, body: r.body } : null;
    },
    async probe(target: string) {
      try {
        const ac = new AbortController();
        const t = setTimeout(() => ac.abort(), 8000);
        const res = await guardedFetch(target, { method: "GET", redirect: "manual", signal: ac.signal, headers: { "user-agent": UA } });
        clearTimeout(t);
        return res.status;
      } catch {
        return null;
      }
    },
  };

  const findings: Finding[] = [];
  for (const rule of liveRules) findings.push(...(await safeRun(() => rule.run(ctx), rule.id)));

  // ── Çok-sayfa crawl + crawl kuralları ─────────────────────────────────────
  const crawlOpts: CrawlOptions = { ...DEFAULT_CRAWL, maxPages: opts.maxPages, crawlEnabled: true };
  const crawlData = await crawlSite(primary, crawlOpts);
  for (const rule of crawlRules) findings.push(...(await safeRun(() => rule.run(crawlData), rule.id)));

  // ── Derin kapsam toplayıcı (site-geneli alt/a11y/özet) ────────────────────
  const coverage = collectCoverage(crawlData);
  findings.push(...coverageFindings(coverage));
  const internalLinks = buildInternalLinkReport(crawlData);
  findings.push(...internalLinkFindings(internalLinks));
  const entity = collectEntityReport(crawlData);
  const geo = collectGeoReport(crawlData);

  // ── Sunucu / güvenlik başlıkları + yanıt süresi ───────────────────────────
  const [responseMs, httpsUpgrade] = opts.external
    ? await Promise.all([measureResponseTime(primary.finalUrl), checkHttpsUpgrade(origin)])
    : [primary.ms, null];
  const mixedContentPages = crawlData.pages.filter(pageHasMixedContent).map((p) => p.url);
  findings.push(
    ...analyzeServerHeaders(primary.headers, {
      responseMs,
      httpsUpgrade,
      mixedContentPages,
      pageCount: crawlData.pages.length,
    }),
  );

  // ── PSI (mobil + masaüstü) ────────────────────────────────────────────────
  let psi: PsiOutcome | null = null;
  if (opts.external) {
    psi = await collectPsi(primary.finalUrl, opts.psiApiKey);
    findings.push(...psiFindings(psi));
  }

  // ── Backlink (lite) ───────────────────────────────────────────────────────
  const backlinks: BacklinkResult = opts.external
    ? await analyzeBacklinks(origin)
    : { mode: "lite", source: "unavailable", capturedUrls: null, note: L("Dış çağrılar kapalı (--no-external).", "External calls disabled (--no-external).") };
  findings.push(...backlinkFindings(backlinks));
  const authority = authorityReportFor(backlinks);

  // ── Rapor dili: TR gömülü kalır, EN sözlükten çözülür (eksikse TR fallback) ──
  const localized = localizeFindings(findings, opts.lang);

  // ── Skorlama (dilden bağımsız id/severity üzerinden) ───────────────────────
  const score = scoreDeep(localized);

  return {
    tool: "seo-lint",
    mode: "deep",
    version: "0.1.0",
    generatedAt: new Date().toISOString(),
    lang: opts.lang,
    target: {
      url,
      finalUrl: primary.finalUrl,
      origin,
      status: primary.status,
      responseMs,
    },
    crawl: {
      pages: crawlData.pages.length,
      maxPages: opts.maxPages,
      truncated: crawlData.truncated,
      sitemapFound: crawlData.sitemapFound,
      sitemapUrls: crawlData.sitemapUrls.length,
      robotsFound: crawlData.robotsBody != null,
    },
    score,
    psi,
    backlinks,
    coverage,
    internalLinks,
    entity,
    geo,
    authority,
    findings: localized,
  };
}
