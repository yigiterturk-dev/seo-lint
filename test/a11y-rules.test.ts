import { describe, it, expect } from "vitest";
import type { StaticContext, Framework } from "../src/core/rule.js";
import { makeLiveCtx } from "./helpers.js";
import { a11yRule } from "../src/live/a11y.js";
import { minimatch } from "./minimatch.js";

const ids = (fs: { id: string }[]) => fs.map((f) => f.id);

function makeStaticCtx(
  files: Record<string, string>,
  framework: Framework = "next",
): StaticContext {
  const names = Object.keys(files);
  return {
    projectName: "test",
    root: "/virtual",
    framework,
    pkg: { dependencies: { next: "15.0.0" } },
    glob(patterns) {
      const pats = Array.isArray(patterns) ? patterns : [patterns];
      return names.filter((n) => pats.some((p) => minimatch(n, p)));
    },
    read(rel) {
      return files[rel] ?? null;
    },
  };
}

// Erişilebilir HTML: her kontrolün adı var, role geçerli, id benzersiz.
const GOOD_A11Y = `<!doctype html><html lang="tr"><head><title>İyi Sayfa</title></head><body>
  <form>
    <label for="email">E-posta</label>
    <input id="email" type="email">
    <label>Ad <input type="text"></label>
    <input type="hidden" name="csrf">
    <input type="submit" value="Gönder">
  </form>
  <button aria-label="Menüyü aç"><svg aria-hidden="true"></svg></button>
  <button>Kaydet</button>
  <a href="/hakkinda">Hakkında</a>
  <a href="/" aria-label="Ana sayfa"><img src="/logo.svg" alt="Logo"></a>
  <div role="navigation"><a href="/x">x</a></div>
</body></html>`;

// Kötü HTML: label yok, boş buton/link, geçersiz role, yinelenen id, pozitif tabindex.
const BAD_A11Y = `<!doctype html><html lang="tr"><head><title>Kötü</title></head><body>
  <form>
    <input type="text" placeholder="Ara">
    <select><option>A</option></select>
    <input type="email">
  </form>
  <button><svg></svg></button>
  <button></button>
  <a href="/target"><svg></svg></a>
  <a href="/empty"></a>
  <div role="navigasyon">geçersiz role</div>
  <span id="dup">1</span>
  <span id="dup">2</span>
  <div tabindex="5">pozitif tabindex</div>
</body></html>`;

describe("live/a11y", () => {
  it("erişilebilir sayfada bulgu üretmez", () => {
    expect(a11yRule.run(makeLiveCtx(GOOD_A11Y))).toEqual([]);
  });

  it("label eksik form alanlarını yakalar (yüksek)", () => {
    const f = a11yRule.run(makeLiveCtx(BAD_A11Y)) as any[];
    const hit = f.find((x) => x.id === "live/a11y/input-no-label");
    expect(hit).toBeTruthy();
    expect(hit.severity).toBe("high");
  });

  it("erişilebilir adı olmayan buton ve linkleri yakalar", () => {
    const f = ids(a11yRule.run(makeLiveCtx(BAD_A11Y)) as any[]);
    expect(f).toContain("live/a11y/button-no-name");
    expect(f).toContain("live/a11y/link-no-name");
  });

  it("geçersiz role, yinelenen id ve pozitif tabindex'i yakalar", () => {
    const f = ids(a11yRule.run(makeLiveCtx(BAD_A11Y)) as any[]);
    expect(f).toContain("live/a11y/invalid-role");
    expect(f).toContain("live/a11y/duplicate-id");
    expect(f).toContain("live/a11y/positive-tabindex");
  });

  it("lang/title/alt/başlık-atlama tekrarını YAPMAZ (koordinasyon)", () => {
    const f = ids(a11yRule.run(makeLiveCtx(BAD_A11Y)) as any[]);
    expect(f).not.toContain("live/a11y/no-lang");
    expect(f).not.toContain("live/a11y/no-title");
    expect(f.some((id) => id.includes("alt"))).toBe(false);
  });
});

