import { describe, it, expect } from "vitest";
import { makePage, makeCrawlData } from "./helpers.js";
import { perfSignalsRule } from "../src/crawl/perf-signals.js";

const ids = (fs: { id: string }[]) => fs.map((f) => f.id);

// Temiz sayfa: tek stylesheet, preconnect var, küçük DOM, defer script.
const GOOD = `<!doctype html><html lang="tr"><head>
  <title>İyi</title>
  <link rel="stylesheet" href="/app.css">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css?family=Inter">
  <script src="/app.js" defer></script>
</head><body><h1>Merhaba</h1><p>içerik</p></body></html>`;

// Kötü sayfa: 5 render-blocking stylesheet, preconnect yok, 5 senkron script.
const BAD = `<!doctype html><html lang="tr"><head>
  <title>Kötü</title>
  <link rel="stylesheet" href="/a.css">
  <link rel="stylesheet" href="/b.css">
  <link rel="stylesheet" href="/c.css">
  <link rel="stylesheet" href="/d.css">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css?family=X">
  <script src="/1.js"></script>
  <script src="/2.js"></script>
  <script src="/3.js"></script>
  <script src="/4.js"></script>
  <script src="/5.js"></script>
</head><body><h1>x</h1></body></html>`;

// Aşırı DOM: 1600 boş <span>.
const HUGE_DOM = `<!doctype html><html lang="tr"><head><title>Dev</title></head><body>${"<span>x</span>".repeat(1600)}</body></html>`;

describe("crawl/perf", () => {
  it("temiz sayfada sinyal üretmez", () => {
    const data = makeCrawlData([makePage("https://x.com/", GOOD)]);
    expect(perfSignalsRule.run(data)).toEqual([]);
  });

  it("render-blocking CSS + senkron script yakalar", () => {
    const data = makeCrawlData([makePage("https://x.com/", BAD)]);
    const f = ids(perfSignalsRule.run(data) as any[]);
    expect(f).toContain("crawl/perf/render-blocking-css");
    expect(f).toContain("crawl/perf/many-sync-scripts");
  });

  it("kritik üçüncü-parti origin için preconnect eksikliğini yakalar", () => {
    const data = makeCrawlData([makePage("https://x.com/", BAD)]);
    expect(ids(perfSignalsRule.run(data) as any[])).toContain("crawl/perf/no-preconnect");
  });

  it("aşırı DOM boyutunu yakalar", () => {
    const data = makeCrawlData([makePage("https://x.com/", HUGE_DOM)]);
    expect(ids(perfSignalsRule.run(data) as any[])).toContain("crawl/perf/large-dom");
  });

  it("severity HTML sezgiseli olduğu için critical/high değil (kalibrasyon)", () => {
    const data = makeCrawlData([makePage("https://x.com/", BAD)]);
    const f = perfSignalsRule.run(data) as any[];
    expect(f.every((x) => x.severity === "medium" || x.severity === "low")).toBe(true);
  });
});
