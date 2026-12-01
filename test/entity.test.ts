import { describe, expect, it } from "vitest";
import { parse } from "node-html-parser";
import { collectEntityReport } from "../src/deep/entity.js";

describe("entity visibility", () => {
  it("summarizes Organization JSON-LD and sameAs completeness", () => {
    const report = collectEntityReport({
      origin: "https://example.com", startUrl: "https://example.com", pagesByUrl: new Map(), sitemapUrls: [], sitemapFound: false, robotsBody: null, llmsTxt: null, maxPages: 1, crawlEnabled: true, truncated: false,
      pages: [{ url: "https://example.com", finalUrl: "https://example.com", status: 200, ok: true, html: "", root: parse('<script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Demo","url":"https://example.com","sameAs":["https://linkedin.com/company/demo"]}</script>'), headers: {}, redirectChain: [], title: "", metaDescription: "", h1s: [], wordCount: 1, canonical: null, bytes: 10, internalLinks: [], externalLinks: [] }], probe: async () => 200, resolveChain: async () => null,
    });
    expect(report.organization).toMatchObject({ present: true, complete: true, pages: 1 });
    expect(report.types.Organization).toBe(1);
  });
});
