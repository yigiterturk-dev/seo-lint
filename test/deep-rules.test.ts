import { describe, it, expect } from "vitest";
import type { Finding } from "../src/core/finding.js";
import {
  bucketForFinding,
  computeBucketScores,
  scoreDeep,
  measurementLabel,
  BUCKETS,
} from "../src/deep/buckets.js";
import { psiFromJson, psiFindings, type PsiOutcome } from "../src/deep/psi.js";
import { analyzeServerHeaders } from "../src/deep/server.js";

function f(id: string, severity: Finding["severity"], category: Finding["category"] = "On-Page"): Finding {
  return { id, title: id, category, severity, evidence: "", remediation: "" };
}

describe("bucket mapping", () => {
  it("maps ids to the right Seobility buckets", () => {
    expect(bucketForFinding(f("live/title-meta/no-title", "critical"))).toBe("Meta");
    expect(bucketForFinding(f("live/headings/multiple-h1", "medium", "On-Page"))).toBe("Yapı");
    expect(bucketForFinding(f("crawl/thin-content/low-words", "medium"))).toBe("İçerik");
    expect(bucketForFinding(f("live/crawl/no-https", "critical", "Crawlability"))).toBe("Teknik");
    expect(bucketForFinding(f("deep/server/security-headers", "medium", "Crawlability"))).toBe("Sunucu");
    expect(bucketForFinding(f("crawl/broken-links/internal", "high", "Crawlability"))).toBe("Linkler");
    expect(bucketForFinding(f("live/indexability/no-viewport", "medium", "Indexability"))).toBe("Mobil");
    expect(bucketForFinding(f("deep/psi/mobile", "high", "Performance"))).toBe("Mobil");
    expect(bucketForFinding(f("crawl/perf/render-blocking-css", "medium", "Performans"))).toBe("Performans");
    expect(bucketForFinding(f("crawl/geo/no-llms-txt", "low", "AI/GEO"))).toBe("GEO");
  });

  it("falls back to category when no id prefix matches", () => {
    expect(bucketForFinding(f("weird/unknown-id", "low", "Social"))).toBe("Meta");
    expect(bucketForFinding(f("weird/unknown-id", "low", "Structured Data"))).toBe("Yapı");
  });
});

describe("scoring — balanced (calibration)", () => {
  it("info findings never lower any score", () => {
    const findings = [f("deep/aggregate/coverage-summary", "info", "Performance"), f("live/structured-data/present", "info", "Structured Data")];
    const s = scoreDeep(findings);
    expect(s.overall).toBe(100);
    for (const b of s.buckets) expect(b.score).toBe(100);
  });

  it("a single render-blocking (low) finding does NOT crash the overall score to ~24", () => {
    const s = scoreDeep([f("crawl/perf/render-blocking-css", "medium", "Performans")]);
    // one medium in one bucket → Performans ~95, overall weighted ~99
    expect(s.overall).toBeGreaterThan(90);
    expect(s.buckets.find((b) => b.key === "Performans")!.score).toBeGreaterThan(90);
  });

  it("stacked issues in one bucket lower that bucket but not the whole site to F", () => {
    // 6 issues all in Performans
    const findings = [
      f("crawl/perf/render-blocking-css", "medium", "Performans"),
      f("crawl/perf/many-sync-scripts", "medium", "Performans"),
      f("crawl/perf/large-dom", "medium", "Performans"),
      f("live/performance/large-html", "medium", "Performans"),
      f("live/performance/blocking-scripts", "medium", "Performans"),
      f("crawl/images/no-lazy", "low", "Images"),
    ];
    const s = scoreDeep(findings);
    const perf = s.buckets.find((b) => b.key === "Performans")!;
    expect(perf.score).toBeLessThan(90); // weak spot detected
    expect(perf.score).toBeGreaterThan(30); // but not zeroed
    expect(s.overall).toBeGreaterThan(70); // overall stays "bad but fixable", not 24
  });

  it("criticals meaningfully lower overall but stay in a sane band", () => {
    const findings = [
      f("live/crawl/no-https", "critical", "Crawlability"),
      f("live/title-meta/no-title", "critical", "On-Page"),
      f("crawl/duplicate-title/dupes", "medium", "On-Page"),
    ];
    const s = scoreDeep(findings);
    expect(s.overall).toBeLessThan(95);
    expect(s.overall).toBeGreaterThan(60);
    expect(s.issues.critical).toBe(2);
  });

  it("covers all nine buckets", () => {
    const s = computeBucketScores([]);
    expect(s.map((b) => b.key).sort()).toEqual([...BUCKETS].sort());
  });
});

describe("measurement label", () => {
  it("labels PSI/lighthouse as measured and HTML signals as estimated", () => {
    expect(measurementLabel("deep/psi/mobile")).toBe("measured");
    expect(measurementLabel("crawl/cwv/lighthouse")).toBe("measured");
    expect(measurementLabel("live/performance/blocking-scripts")).toBe("estimated");
    expect(measurementLabel("crawl/perf/render-blocking-css")).toBe("estimated");
    expect(measurementLabel("live/title-meta/no-title")).toBe(null);
  });
});

describe("PSI parse (pure)", () => {
  it("parses lab score + field metrics", () => {
    const json = {
      lighthouseResult: {
        categories: { performance: { score: 0.42 } },
        audits: {
          "largest-contentful-paint": { numericValue: 3800 },
          "cumulative-layout-shift": { numericValue: 0.21 },
          "total-blocking-time": { numericValue: 450 },
        },
      },
      loadingExperience: {
        metrics: {
          LARGEST_CONTENTFUL_PAINT_MS: { percentile: 3800, category: "SLOW" },
          CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile: 21, category: "AVERAGE" },
        },
      },
    };
    const r = psiFromJson(json, "https://x.com", "mobile");
    expect(r.available).toBe(true);
    expect(r.performanceScore).toBe(42);
    expect(r.lab?.lcp).toBe(3800);
    expect(r.field?.lcp.rating).toBe("poor");
  });

  it("degrades gracefully when both strategies unavailable", () => {
    const out: PsiOutcome = {
      keyUsed: false,
      mobile: { available: false, reason: "PSI 429" },
      desktop: { available: false, reason: "PSI 429" },
    };
    const fs = psiFindings(out);
    expect(fs).toHaveLength(1);
    expect(fs[0].id).toBe("deep/psi/unavailable");
    expect(fs[0].severity).toBe("info"); // never penalizes when data missing
  });
});

describe("server headers (pure)", () => {
  it("flags missing security headers, compression, cache, and slow response", () => {
    const fs = analyzeServerHeaders(
      {},
      { responseMs: 1500, httpsUpgrade: true, mixedContentPages: [], pageCount: 10 },
    );
    const ids = fs.map((x) => x.id);
    expect(ids).toContain("deep/server/security-headers");
    expect(ids).toContain("deep/server/no-compression");
    expect(ids).toContain("deep/server/no-cache-headers");
    const rt = fs.find((x) => x.id === "deep/server/response-time")!;
    expect(rt.severity).toBe("medium");
  });

  it("stays quiet when headers are healthy", () => {
    const fs = analyzeServerHeaders(
      {
        "strict-transport-security": "max-age=63072000",
        "content-security-policy": "default-src 'self'",
        "x-content-type-options": "nosniff",
        "x-frame-options": "SAMEORIGIN",
        "referrer-policy": "strict-origin-when-cross-origin",
        "content-encoding": "br",
        "cache-control": "public, max-age=3600",
      },
      { responseMs: 200, httpsUpgrade: true, mixedContentPages: [], pageCount: 10 },
    );
    const ids = fs.map((x) => x.id);
    expect(ids).not.toContain("deep/server/security-headers");
    expect(ids).not.toContain("deep/server/no-compression");
    const rt = fs.find((x) => x.id === "deep/server/response-time")!;
    expect(rt.severity).toBe("info");
  });
});

import { collectCoverage } from "../src/deep/aggregate.js";
import { makePage, makeCrawlData } from "./helpers.js";
describe("deep/aggregate form label", () => {
  it("<label> içine sarılı alanı etiketli sayar, çıplak alanı saymaz", () => {
    const p = makePage("https://x.com/", `<html><body><label>Ad <input name="ad"></label><input name="ciplak"><div aria-hidden="true"><input name="website"></div><input name="hp" aria-hidden="true"></body></html>`);
    expect(collectCoverage(makeCrawlData([p])).formFieldsNoLabel).toBe(1);
  });
});
