import { describe, it, expect } from "vitest";
import { makeLiveCtx, fixtures } from "./helpers.js";
import { titleMetaRule } from "../src/live/title-meta.js";
import { headingsRule } from "../src/live/headings.js";
import { indexabilityRule } from "../src/live/indexability.js";
import { socialRule } from "../src/live/social.js";
import { structuredDataRule } from "../src/live/structured-data.js";
import { hreflangRule } from "../src/live/hreflang.js";
import { imagesRule } from "../src/live/images.js";
import { performanceRule } from "../src/live/performance.js";
import { crawlRule } from "../src/live/crawl.js";

const ids = (fs: { id: string }[]) => fs.map((f) => f.id);

describe("title-meta", () => {
  it("iyi sayfada bulgu üretmez", () => {
    expect(titleMetaRule.run(makeLiveCtx(fixtures.GOOD_PAGE))).toEqual([]);
  });
  it("title yoksa critical verir", () => {
    const ctx = makeLiveCtx(`<html><head></head><body></body></html>`);
    const f = titleMetaRule.run(ctx) as any[];
    expect(ids(f)).toContain("live/title-meta/no-title");
    expect(f.find((x) => x.id === "live/title-meta/no-title").severity).toBe("critical");
  });
  it("description yoksa high verir", () => {
    const ctx = makeLiveCtx(`<html><head><title>Yeterince uzun başlık burada</title></head><body></body></html>`);
    expect(ids(titleMetaRule.run(ctx) as any[])).toContain("live/title-meta/no-description");
  });
});

describe("headings", () => {
  it("iyi sayfada bulgu üretmez", () => {
    expect(headingsRule.run(makeLiveCtx(fixtures.GOOD_PAGE))).toEqual([]);
  });
  it("çoklu H1 + atlama yakalar", () => {
    const f = headingsRule.run(makeLiveCtx(fixtures.BAD_PAGE)) as any[];
    expect(ids(f)).toContain("live/headings/multiple-h1");
    expect(ids(f)).toContain("live/headings/hierarchy-skip");
  });
  it("H1 yoksa yakalar", () => {
    const f = headingsRule.run(makeLiveCtx(`<html><body><h2>x</h2></body></html>`)) as any[];
    expect(ids(f)).toContain("live/headings/no-h1");
  });
});

describe("indexability", () => {
  it("iyi sayfada bulgu üretmez", () => {
    expect(indexabilityRule.run(makeLiveCtx(fixtures.GOOD_PAGE))).toEqual([]);
  });
  it("noindex'i critical yakalar", () => {
    const f = indexabilityRule.run(makeLiveCtx(fixtures.BAD_PAGE)) as any[];
    const noindex = f.find((x) => x.id === "live/indexability/noindex");
    expect(noindex).toBeTruthy();
    expect(noindex.severity).toBe("critical");
  });
  it("X-Robots-Tag header noindex'i yakalar", () => {
    const ctx = makeLiveCtx(fixtures.GOOD_PAGE, { headers: { "x-robots-tag": "noindex" } });
    expect(ids(indexabilityRule.run(ctx) as any[])).toContain("live/indexability/noindex");
  });
  it("viewport/lang/canonical eksikliğini yakalar", () => {
    const f = indexabilityRule.run(makeLiveCtx(fixtures.BAD_PAGE)) as any[];
    expect(ids(f)).toContain("live/indexability/no-viewport");
    expect(ids(f)).toContain("live/indexability/no-lang");
    expect(ids(f)).toContain("live/indexability/no-canonical");
  });
});

describe("social", () => {
  it("iyi sayfada bulgu üretmez", () => {
    expect(socialRule.run(makeLiveCtx(fixtures.GOOD_PAGE))).toEqual([]);
  });
  it("OG yoksa yakalar", () => {
    expect(ids(socialRule.run(makeLiveCtx(fixtures.BAD_PAGE)) as any[])).toContain("live/social/no-og");
  });
});

describe("structured-data", () => {
  it("geçerli JSON-LD'yi info olarak raporlar, hata vermez", () => {
    const f = structuredDataRule.run(makeLiveCtx(fixtures.GOOD_PAGE)) as any[];
    expect(ids(f)).toContain("live/structured-data/present");
    expect(f.every((x) => x.severity === "info")).toBe(true);
  });
  it("hiç JSON-LD yoksa medium verir", () => {
    expect(ids(structuredDataRule.run(makeLiveCtx(fixtures.BAD_PAGE)) as any[])).toContain("live/structured-data/none");
  });
  it("'İ' harfinden sonraki geçerli JSON-LD'yi bozuk saymaz", () => {
    // lowerCaseTagName "İ"yi 2 karaktere çevirip konumları kaydırıyordu, script metnine "</s" taşıyordu (emlakakli yanlış alarmı)
    const ctx = makeLiveCtx(`<html><head><title>İstanbul İzmir</title></head><body><script type="application/ld+json">[{"@context":"https://schema.org","@type":"Organization"}]</script><!--$!--><template data-dgst=""></template><!--/$--></body></html>`);
    expect(ids(structuredDataRule.run(ctx) as any[])).not.toContain("live/structured-data/invalid-json");
  });
  it("bozuk JSON-LD'yi high yakalar", () => {
    const ctx = makeLiveCtx(`<html><head><script type="application/ld+json">{bozuk json,,}</script></head><body></body></html>`);
    const f = structuredDataRule.run(ctx) as any[];
    const bad = f.find((x) => x.id === "live/structured-data/invalid-json");
    expect(bad?.severity).toBe("high");
  });
});

describe("hreflang", () => {
  it("hreflang yoksa sessiz kalır (tek dilli site)", () => {
    expect(hreflangRule.run(makeLiveCtx(fixtures.GOOD_PAGE))).toEqual([]);
  });
  it("geçersiz kod + x-default eksikliğini yakalar", () => {
    const ctx = makeLiveCtx(`<html><head>
      <link rel="alternate" hreflang="türkçe" href="https://x.com/tr">
      <link rel="alternate" hreflang="en" href="https://x.com/en">
    </head><body></body></html>`);
    const f = hreflangRule.run(ctx) as any[];
    expect(ids(f)).toContain("live/hreflang/invalid-code");
    expect(ids(f)).toContain("live/hreflang/no-x-default");
  });
});

describe("images", () => {
  it("iyi sayfada bulgu üretmez", () => {
    expect(imagesRule.run(makeLiveCtx(fixtures.GOOD_PAGE))).toEqual([]);
  });
  it("alt + boyut eksikliğini yakalar", () => {
    const f = imagesRule.run(makeLiveCtx(fixtures.BAD_PAGE)) as any[];
    expect(ids(f)).toContain("live/images/no-alt");
    expect(ids(f)).toContain("live/images/no-dimensions");
  });
});

describe("performance", () => {
  it("blocking script yakalar", () => {
    const f = performanceRule.run(makeLiveCtx(fixtures.BAD_PAGE)) as any[];
    expect(ids(f)).toContain("live/performance/blocking-scripts");
  });
  it("iyi sayfada blocking-script bulgusu yok", () => {
    const f = performanceRule.run(makeLiveCtx(fixtures.GOOD_PAGE)) as any[];
    expect(ids(f)).not.toContain("live/performance/blocking-scripts");
  });
});

describe("crawl", () => {
  it("robots Disallow:/ ile tüm siteyi kapatmayı critical yakalar", async () => {
    const ctx = makeLiveCtx(fixtures.GOOD_PAGE, {
      async fetchText(p: string) {
        if (p.includes("robots")) return { status: 200, body: "User-agent: *\nDisallow: /" };
        return { status: 404, body: "" };
      },
    });
    const f = (await crawlRule.run(ctx)) as any[];
    const blocked = f.find((x) => x.id === "live/crawl/robots-blocks-all");
    expect(blocked?.severity).toBe("critical");
  });
  it("geçerli robots+sitemap ile temiz", async () => {
    const ctx = makeLiveCtx(fixtures.GOOD_PAGE, {
      async fetchText(p: string) {
        if (p.includes("robots"))
          return { status: 200, body: "User-agent: *\nAllow: /\nSitemap: https://example.com/sitemap.xml" };
        return { status: 200, body: '<?xml version="1.0"?><urlset><url><loc>https://example.com/</loc></url></urlset>' };
      },
    });
    const f = (await crawlRule.run(ctx)) as any[];
    expect(f).toEqual([]);
  });
  it("HTTP (HTTPS değil) critical", async () => {
    const ctx = makeLiveCtx(fixtures.GOOD_PAGE, {
      finalUrl: "http://example.com/",
      async fetchText() {
        return { status: 200, body: "Sitemap: x\nAllow: /" };
      },
    });
    const f = (await crawlRule.run(ctx)) as any[];
    expect(f.find((x) => x.id === "live/crawl/no-https")?.severity).toBe("critical");
  });
});

import { reservesSpace } from "../src/live/images.js";
describe("reservesSpace", () => {
  const img = (a: Record<string, string>) => ({ getAttribute: (n: string) => a[n] });
  it("öznitelik, aspect-ratio ya da satır içi sabit boyut yer ayırır", () => {
    expect(reservesSpace(img({ width: "24", height: "24" }))).toBe(true);
    expect(reservesSpace(img({ style: "aspect-ratio:4/3" }))).toBe(true);
    expect(reservesSpace(img({ style: "width:24px;height:24px" }))).toBe(true);
  });
  it("yalnız genişlik ya da hiçbir şey yer ayırmaz", () => {
    expect(reservesSpace(img({ width: "24" }))).toBe(false);
    expect(reservesSpace(img({ style: "width:100%" }))).toBe(false);
    expect(reservesSpace(img({}))).toBe(false);
  });
});
