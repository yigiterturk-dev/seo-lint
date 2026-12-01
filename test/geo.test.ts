import { describe, expect, it } from "vitest";
import { parse } from "node-html-parser";
import { collectGeoReport } from "../src/deep/geo.js";

describe("GEO visibility", () => {
  it("scores llms, question answers and entity signals", () => {
    const paragraph = Array.from({ length: 20 }, () => "Bu cevap kullanıcıya doğrudan ve özgün bilgi verir.").join(" ");
    const report = collectGeoReport({
      origin: "https://example.com", startUrl: "https://example.com", pagesByUrl: new Map(), sitemapUrls: [], sitemapFound: false, robotsBody: null, llmsTxt: { status: 200, body: "# Demo" }, maxPages: 1, crawlEnabled: true, truncated: false,
      pages: [{ url: "https://example.com", finalUrl: "https://example.com", status: 200, ok: true, html: "", root: parse(`<h2>SEO nedir?</h2><p>${paragraph}</p><script type="application/ld+json">{"@type":"Organization"}</script>`), headers: {}, redirectChain: [], title: "", metaDescription: "", h1s: [], wordCount: 50, canonical: null, bytes: 10, internalLinks: [], externalLinks: [] }], probe: async () => 200, resolveChain: async () => null,
    });
    expect(report).toMatchObject({ score: 100, llmsTxt: { present: true }, questionHeadingPages: 1, answerablePages: 1, entitySchemaPresent: true });
    expect(report.citationCandidates).toHaveLength(1);
  });
});
