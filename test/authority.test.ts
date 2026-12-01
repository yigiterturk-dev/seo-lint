import { describe, expect, it } from "vitest";
import { authorityChangesFor, authorityReportFor } from "../src/deep/authority.js";

describe("backlink-lite authority", () => {
  it("keeps Common Crawl visibility separate from backlink claims", () => {
    const report = authorityReportFor({ mode: "lite", source: "common-crawl", capturedUrls: 240, note: "proxy" });
    expect(report.visibilityBand).toBe("growing");
    expect(report.caveat).toContain("backlink");
  });

  it("tracks captured URL proxy changes across snapshots", () => {
    const changes = authorityChangesFor([
      { at: "2026-10-01", backlinks: { mode: "lite", source: "common-crawl", capturedUrls: 100, note: "" } },
      { at: "2026-10-02", backlinks: { mode: "lite", source: "common-crawl", capturedUrls: 140, note: "" } },
    ]);
    expect(changes[0]).toMatchObject({ previous: 100, current: 140, delta: 40, direction: "gained" });
  });
});
