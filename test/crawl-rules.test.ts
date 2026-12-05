import { describe, it, expect } from "vitest";
import { makePage, makeCrawlData } from "./helpers.js";
import { duplicateTitleRule } from "../src/crawl/duplicate-title.js";
import { duplicateDescriptionRule } from "../src/crawl/duplicate-description.js";
import { thinContentRule } from "../src/crawl/thin-content.js";
import { h1AuditRule } from "../src/crawl/h1-audit.js";
import { orphanPagesRule } from "../src/crawl/orphan-pages.js";
import { sitemapCoverageRule } from "../src/crawl/sitemap-coverage.js";
import { brokenLinksRule } from "../src/crawl/broken-links.js";
import { redirectChainsRule } from "../src/crawl/redirect-chains.js";
import { canonicalConflictsRule } from "../src/crawl/canonical-conflicts.js";
import { hreflangMatrixRule } from "../src/crawl/hreflang-matrix.js";
import { structuredDataTypesRule } from "../src/crawl/structured-data-types.js";
import { geoRule } from "../src/crawl/geo.js";
import { imageOptimizationRule } from "../src/crawl/image-optimization.js";

const ids = (fs: { id: string }[]) => fs.map((f) => f.id);

const richBody = Array.from({ length: 60 }, (_, i) => `kelime${i} içerik dolu paragraf metni`).join(" ");
function page(url: string, opts: { title?: string; desc?: string; h1?: number; canonical?: string; extra?: string; body?: string } = {}) {
  const h1 = opts.h1 ?? 1;
  const h1html = Array.from({ length: h1 }, (_, i) => `<h1>Başlık ${i}</h1>`).join("");
  const canonical = opts.canonical ? `<link rel="canonical" href="${opts.canonical}">` : "";
  const desc = opts.desc ? `<meta name="description" content="${opts.desc}">` : "";
  return makePage(
    url,
    `<!doctype html><html lang="tr"><head><title>${opts.title ?? "Benzersiz Başlık " + url}</title>${desc}${canonical}${opts.extra ?? ""}</head><body>${h1html}<p>${opts.body ?? richBody}</p></body></html>`,
  );
}

describe("crawl/duplicate-title", () => {
  it("yinelenen title yakalar", () => {
    const data = makeCrawlData([page("https://x.com/a", { title: "Aynı Başlık" }), page("https://x.com/b", { title: "Aynı Başlık" })]);
    expect(ids(duplicateTitleRule.run(data) as any[])).toContain("crawl/duplicate-title/dupes");
  });
  it("benzersiz başlıklarda sessiz", () => {
    const data = makeCrawlData([page("https://x.com/a", { title: "Bir" }), page("https://x.com/b", { title: "İki" })]);
    expect(duplicateTitleRule.run(data)).toEqual([]);
  });
  it("noindex ya da başka adrese canonical veren sayfayı saymaz", () => {
    const data = makeCrawlData([
      page("https://x.com/a", { title: "Aynı" }),
      page("https://x.com/giris", { title: "Aynı", extra: '<meta name="robots" content="noindex">' }),
      page("https://x.com/?from=s", { title: "Aynı", extra: '<link rel="canonical" href="https://x.com/a">' }),
    ]);
    expect(duplicateTitleRule.run(data)).toEqual([]);
  });
});

describe("crawl/duplicate-description", () => {
  it("yinelenen description yakalar", () => {
    const d = "Bu aynı meta açıklaması iki sayfada tekrar ediyor test amaçlı uzun metin.";
    const data = makeCrawlData([page("https://x.com/a", { desc: d }), page("https://x.com/b", { desc: d })]);
    expect(ids(duplicateDescriptionRule.run(data) as any[])).toContain("crawl/duplicate-description/dupes");
  });
  it("farklı description'larda sessiz", () => {
    const data = makeCrawlData([page("https://x.com/a", { desc: "Birinci açıklama" }), page("https://x.com/b", { desc: "İkinci açıklama" })]);
    expect(duplicateDescriptionRule.run(data)).toEqual([]);
  });
});

describe("crawl/thin-content", () => {
  it("ince içerik yakalar", () => {
    const data = makeCrawlData([page("https://x.com/a", { body: "kısa" })]);
    expect(ids(thinContentRule.run(data) as any[])).toContain("crawl/thin-content/low-words");
  });
  it("zengin içerikte sessiz", () => {
    const data = makeCrawlData([page("https://x.com/a")]);
    expect(thinContentRule.run(data)).toEqual([]);
  });
});

describe("crawl/h1", () => {
  it("eksik ve çoklu H1 yakalar", () => {
    const data = makeCrawlData([page("https://x.com/a", { h1: 0 }), page("https://x.com/b", { h1: 3 })]);
    const f = ids(h1AuditRule.run(data) as any[]);
    expect(f).toContain("crawl/h1/missing");
    expect(f).toContain("crawl/h1/multiple");
  });
  it("tek H1'de sessiz", () => {
    const data = makeCrawlData([page("https://x.com/a", { h1: 1 })]);
    expect(h1AuditRule.run(data)).toEqual([]);
  });
});

describe("crawl/orphan-pages", () => {
  it("sitemap'te olup linklenmeyen sayfayı yakalar", () => {
    const home = makePage("https://x.com/", `<html><body><a href="/a">a</a></body></html>`);
    const data = makeCrawlData([home], {
      startUrl: "https://x.com/",
      sitemapFound: true,
      sitemapUrls: ["https://x.com/", "https://x.com/a", "https://x.com/orphan"],
    });
    const f = ids(orphanPagesRule.run(data) as any[]);
    expect(f).toContain("crawl/orphan-pages/sitemap-unlinked");
  });
  it("does not flag orphans when the crawl was truncated", () => {
    const home = makePage("https://x.com/", `<html><body><a href="/a">a</a></body></html>`);
    const data = makeCrawlData([home], {
      startUrl: "https://x.com/",
      sitemapFound: true,
      truncated: true,
      sitemapUrls: ["https://x.com/", "https://x.com/a", "https://x.com/orphan"],
    });
    expect(ids(orphanPagesRule.run(data) as any[])).not.toContain("crawl/orphan-pages/sitemap-unlinked");
  });
  it("sitemap yoksa sessiz", () => {
    const data = makeCrawlData([page("https://x.com/")]);
    expect(orphanPagesRule.run(data)).toEqual([]);
  });
});

describe("crawl/sitemap-coverage", () => {
  it("bayat (4xx) sitemap girişini yakalar", async () => {
    const data = makeCrawlData([page("https://x.com/")], {
      sitemapFound: true,
      sitemapUrls: ["https://x.com/", "https://x.com/dead"],
      async probe(u: string) {
        return u.includes("dead") ? 404 : 200;
      },
    });
    const f = ids((await sitemapCoverageRule.run(data)) as any[]);
    expect(f).toContain("crawl/sitemap-coverage/stale");
    expect(f).toContain("crawl/sitemap-coverage/summary");
  });
  it("sitemap yoksa sessiz", async () => {
    const data = makeCrawlData([page("https://x.com/")]);
    expect(await sitemapCoverageRule.run(data)).toEqual([]);
  });
});

describe("crawl/broken-links", () => {
  it("kırık iç link yakalar", async () => {
    const home = makePage("https://x.com/", `<html><body><a href="/broken">x</a><a href="https://ext.com/dead">y</a></body></html>`);
    const data = makeCrawlData([home], {
      async probe(u: string) {
        return u.includes("broken") ? 404 : u.includes("dead") ? 500 : 200;
      },
    });
    const f = ids((await brokenLinksRule.run(data)) as any[]);
    expect(f).toContain("crawl/broken-links/internal");
    expect(f).toContain("crawl/broken-links/external");
  });
  it("tüm linkler sağlamsa sessiz", async () => {
    const home = makePage("https://x.com/", `<html><body><a href="/ok">x</a></body></html>`);
    const data = makeCrawlData([home], { async probe() { return 200; } });
    expect(await brokenLinksRule.run(data)).toEqual([]);
  });
});

describe("crawl/redirect-chains", () => {
  it("2+ hop zinciri yakalar", () => {
    const p = makePage("https://x.com/a", `<html><body>x</body></html>`, {
      redirectChain: [
        { url: "https://x.com/a", status: 301, location: "/b" },
        { url: "https://x.com/b", status: 301, location: "/c" },
      ],
      finalUrl: "https://x.com/c",
    });
    expect(ids(redirectChainsRule.run(makeCrawlData([p])) as any[])).toContain("crawl/redirect-chains/multi-hop");
  });
  it("tek hop/yönlendirmesiz sessiz", () => {
    expect(redirectChainsRule.run(makeCrawlData([page("https://x.com/a")]))).toEqual([]);
  });
});

describe("crawl/canonical-conflicts", () => {
  it("self olmayan ve cross-origin canonical yakalar", () => {
    const a = page("https://x.com/a", { canonical: "https://x.com/b" });
    const b = page("https://x.com/c", { canonical: "https://other.com/z" });
    const f = ids(canonicalConflictsRule.run(makeCrawlData([a, b])) as any[]);
    expect(f).toContain("crawl/canonical-conflicts/non-self");
    expect(f).toContain("crawl/canonical-conflicts/cross-origin");
  });
  it("self-canonical'da sessiz", () => {
    const a = page("https://x.com/a", { canonical: "https://x.com/a" });
    expect(canonicalConflictsRule.run(makeCrawlData([a]))).toEqual([]);
  });
});

describe("crawl/hreflang-matrix", () => {
  it("geçersiz kod + karşılıksız bağ yakalar", () => {
    const a = makePage(
      "https://x.com/tr",
      `<html><head><link rel="alternate" hreflang="türkçe" href="https://x.com/tr"><link rel="alternate" hreflang="en" href="https://x.com/en"></head><body>x</body></html>`,
    );
    const b = makePage("https://x.com/en", `<html><head></head><body>x</body></html>`);
    const f = ids(hreflangMatrixRule.run(makeCrawlData([a, b])) as any[]);
    expect(f).toContain("crawl/hreflang-matrix/invalid-code");
    expect(f).toContain("crawl/hreflang-matrix/non-reciprocal");
  });
  it("yazı alt etiketli kodları (zh-Hans, zh-Hant-TW) geçerli sayar", () => {
    const a = makePage(
      "https://x.com/zh",
      `<html><head><link rel="alternate" hreflang="zh-Hans" href="https://x.com/zh"><link rel="alternate" hreflang="zh-Hant-TW" href="https://x.com/zh"></head><body>x</body></html>`,
    );
    expect(ids(hreflangMatrixRule.run(makeCrawlData([a])) as any[])).not.toContain("crawl/hreflang-matrix/invalid-code");
  });
  it("hreflang yoksa sessiz", () => {
    expect(hreflangMatrixRule.run(makeCrawlData([page("https://x.com/a")]))).toEqual([]);
  });
});

describe("crawl/structured-data", () => {
  it("Product eksik alanı + Organization yokluğunu yakalar", () => {
    const p = makePage(
      "https://x.com/p",
      `<html><head><script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"X"}</script></head><body>x</body></html>`,
    );
    const f = ids(structuredDataTypesRule.run(makeCrawlData([p])) as any[]);
    expect(f).toContain("crawl/structured-data/shape");
    expect(f).toContain("crawl/structured-data/no-organization");
  });
  it("geçerli Organization'da özet verir, şekil hatası yok", () => {
    const p = makePage(
      "https://x.com/",
      `<html><head><script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"X"}</script></head><body>x</body></html>`,
    );
    const f = ids(structuredDataTypesRule.run(makeCrawlData([p])) as any[]);
    expect(f).toContain("crawl/structured-data/types-summary");
    expect(f).not.toContain("crawl/structured-data/shape");
  });
});

describe("crawl/geo", () => {
  it("llms.txt + soru başlığı yokluğunu yakalar", () => {
    const pages = [
      page("https://x.com/a"),
      page("https://x.com/b"),
      page("https://x.com/c"),
    ];
    const f = ids(geoRule.run(makeCrawlData(pages)) as any[]);
    expect(f).toContain("crawl/geo/no-llms-txt");
    expect(f).toContain("crawl/geo/no-question-headings");
    expect(f).toContain("crawl/geo/summary");
  });
  it("llms.txt varsa ve soru başlığı varsa o bulgular yok", () => {
    const p = makePage("https://x.com/", `<html><body><h2>SEO nedir?</h2><p>${richBody}</p></body></html>`);
    const data = makeCrawlData([p], { llmsTxt: { status: 200, body: "# Marka" } });
    const f = ids(geoRule.run(data) as any[]);
    expect(f).not.toContain("crawl/geo/no-llms-txt");
    expect(f).not.toContain("crawl/geo/no-question-headings");
  });
});

describe("crawl/images", () => {
  it("eski format + boyutsuz görsel yakalar", () => {
    const p = makePage(
      "https://x.com/",
      `<html><body><img src="/a.jpg"><img src="/b.png"></body></html>`,
    );
    const f = ids(imageOptimizationRule.run(makeCrawlData([p])) as any[]);
    expect(f).toContain("crawl/images/legacy-format");
    expect(f).toContain("crawl/images/no-dimensions");
  });
  it("modern format + boyutlu görselde temiz", () => {
    const p = makePage(
      "https://x.com/",
      `<html><body><img src="/a.webp" width="800" height="600"></body></html>`,
    );
    const f = ids(imageOptimizationRule.run(makeCrawlData([p])) as any[]);
    expect(f).not.toContain("crawl/images/legacy-format");
    expect(f).not.toContain("crawl/images/no-dimensions");
  });
});
