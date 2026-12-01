import { describe, expect, it } from "vitest";
import { assertPublicUrl, guardedFetch, isPublicAddress } from "../src/net/guard.js";

describe("crawler SSRF guard", () => {
  it("classifies addresses", () => {
    for (const address of ["127.0.0.1", "10.0.0.1", "169.254.169.254", "192.168.1.1", "::1", "fc00::1", "::ffff:127.0.0.1"]) expect(isPublicAddress(address), address).toBe(false);
    for (const address of ["1.1.1.1", "2606:4700:4700::1111"]) expect(isPublicAddress(address), address).toBe(true);
  });

  it("rejects internal targets before connecting", async () => {
    expect(() => assertPublicUrl("http://169.254.169.254/latest/meta-data")).toThrow(/not publicly routable/);
    expect(() => assertPublicUrl("http://localhost:3000/")).toThrow();
    expect(() => assertPublicUrl("http://db.internal/")).toThrow(/not a public domain/);
    await expect(guardedFetch("http://[::1]/")).rejects.toThrow(/not publicly routable/);
  });

  it("rejects names that resolve to loopback at connect time", async () => {
    await expect(guardedFetch("http://localtest.me/")).rejects.toThrow();
  });
});
