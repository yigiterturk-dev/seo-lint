import { describe, it, expect } from "vitest";
import type { Finding } from "../src/core/finding.js";
import { localizeFinding, localizeFindings, hasEnglish, englishEntryCount, withLang, L } from "../src/core/i18n.js";
import { titleMetaRule } from "../src/live/title-meta.js";
import { makeLiveCtx } from "./helpers.js";

function finding(overrides: Partial<Finding> = {}): Finding {
  return {
    id: "live/structured-data/invalid-json",
    title: "Geçersiz JSON-LD (blok #2)",
    category: "Structured Data",
    severity: "high",
    evidence: "Parse hatası: x",
    remediation: "...",
    params: { index: 2, error: "Unexpected token", raw: "<script>" },
    ...overrides,
  };
}

describe("i18n — finding localization", () => {
  it("leaves Turkish output untouched", () => {
    const f = finding();
    expect(localizeFinding(f, "tr")).toBe(f);
    const list = [f];
    expect(localizeFindings(list, "tr")).toBe(list);
  });

  it("translates a known id and interpolates params into placeholders", () => {
    const en = localizeFinding(finding(), "en");
    expect(en.title).toBe("Invalid JSON-LD (block #2)");
    expect(en.evidence).toContain("Unexpected token");
    expect(en.evidence).not.toContain("{error}");
    expect(en.evidence).not.toContain("{raw}");
  });

  it("falls back to the Turkish text for untranslated ids", () => {
    const f = finding({ id: "live/title-meta/no-title", title: "Sayfa <title> etiketi yok", params: undefined });
    const en = localizeFinding(f, "en");
    expect(en.title).toBe("Sayfa <title> etiketi yok");
  });

  it("keeps Turkish when an English entry omits a field", () => {
    const en = localizeFinding(finding(), "en");
    expect(en.remediation).toBe("Fix the JSON-LD syntax; an invalid block is ignored by Google.");
  });

  it("exposes coverage helpers", () => {
    expect(hasEnglish("live/structured-data/invalid-json")).toBe(true);
    expect(hasEnglish("live/title-meta/no-title")).toBe(false);
    expect(englishEntryCount()).toBeGreaterThan(0);
  });
});

describe("withLang / L", () => {
  it("varsayılan TR, withLang('en') içinde EN döner (await sonrası dahil)", async () => {
    expect(L("tr", "en")).toBe("tr");
    const out = await withLang("en", async () => {
      await new Promise((r) => setTimeout(r, 1));
      return L("tr", "en");
    });
    expect(out).toBe("en");
    expect(L("tr", "en")).toBe("tr");
  });

  it("kurallar withLang('en') içinde İngilizce bulgu üretir", () => {
    const ctx = makeLiveCtx(`<html><head></head><body></body></html>`);
    const tr = titleMetaRule.run(ctx);
    const en = withLang("en", () => titleMetaRule.run(ctx));
    expect(tr[0].title).toBe("Sayfa <title> etiketi yok");
    expect(en[0].title).toBe("Page has no <title> tag");
    expect(en.every((f) => !/[çğıöşüÇĞİÖŞÜ]/.test(f.title + f.remediation))).toBe(true);
  });
});
