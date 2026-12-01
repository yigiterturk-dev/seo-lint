import { describe, it, expect } from "vitest";
import { buildDeepHtml } from "../src/deep/report-html.js";
import type { DeepReport } from "../src/deep/runner.js";

function report(): DeepReport {
  return {
    tool: "seo-lint",
    mode: "deep",
    version: "0.2.0",
    generatedAt: new Date("2026-01-01T00:00:00Z").toISOString(),
    lang: "en",
    target: { url: "https://example.com", finalUrl: "https://example.com/", origin: "https://example.com", status: 200, responseMs: 100 },
    crawl: { pages: 1, maxPages: 1, truncated: false, sitemapFound: false, sitemapUrls: 0, robotsFound: false },
    score: {
      overall: 83,
      grade: "B",
      issues: { critical: 0, warning: 2, info: 0, total: 2 },
      buckets: [
        { key: "Meta", labelEn: "Meta", score: 70, grade: "C", counts: { critical: 0, warning: 1, info: 0 }, findings: [{ id: "live/title-meta/no-title", title: "Missing title", category: "On-Page", severity: "high", evidence: "", remediation: "Add a title." }] },
      ],
    },
    psi: null,
    backlinks: { mode: "lite", source: "unavailable", capturedUrls: null, note: "lite" } as DeepReport["backlinks"],
    coverage: {} as DeepReport["coverage"],
    internalLinks: {} as DeepReport["internalLinks"],
    entity: {} as DeepReport["entity"],
    geo: {} as DeepReport["geo"],
    authority: {} as DeepReport["authority"],
    findings: [{ id: "live/title-meta/no-title", title: "Missing title", category: "On-Page", severity: "high", evidence: "", remediation: "Add a title." }],
  };
}

describe("white-label report HTML", () => {
  it("defaults to the seo-lint signature", () => {
    const html = buildDeepHtml(report());
    expect(html).toContain("seo-lint");
    expect(html).toContain("--brand:#6c7bff");
    expect(html).toContain("seo-lint ·");
  });

  it("applies an agency brand: name, accent, footer, and hides the signature", () => {
    const html = buildDeepHtml(report(), { brand: { name: "Acme Agency", accent: "#ff6600", footer: "Prepared by Acme", hidePoweredBy: true } });
    expect(html).toContain("Acme Agency");
    expect(html).toContain("--brand:#ff6600");
    expect(html).toContain("Prepared by Acme");
    expect(html).not.toContain("seo-lint ·");
  });

  it("sanitizes an unsafe brand name, accent and footer", () => {
    const html = buildDeepHtml(report(), { brand: { name: "<script>x</script>", accent: "javascript:alert(1)", footer: "<img src=x onerror=1>" } });
    expect(html).not.toContain("<script>x");
    expect(html).toContain("--brand:#6c7bff"); // bad accent falls back
    expect(html).not.toContain("<img src=x");
  });
});
