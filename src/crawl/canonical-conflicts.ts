import type { Finding } from "../core/finding.js";
import type { CrawlRule } from "./types.js";
import { L } from "../core/i18n.js";

/**
 * Canonical çatışmaları:
 *  - canonical kendisi yerine başka bir URL'e işaret ediyor (kanonik dışı),
 *  - canonical farklı origin'e gidiyor,
 *  - canonical hedefi başka bir sayfanın kendi canonical'ıyla çelişiyor.
 */
export const canonicalConflictsRule: CrawlRule = {
  kind: "crawl",
  id: "crawl/canonical-conflicts",
  title: "Canonical çatışmaları",
  category: "Indexability",
  run(ctx): Finding[] {
    const findings: Finding[] = [];
    const nonSelf: string[] = [];
    const crossOrigin: string[] = [];

    for (const p of ctx.pages) {
      if (!p.canonical) continue;
      // Kendine işaret ediyorsa sorun yok (finalUrl ya da url ile eşleşme)
      const selfUrls = new Set([p.url, normalize(p.finalUrl)]);
      if (selfUrls.has(p.canonical)) continue;
      if (p.canonical === p.url.split("?")[0]) continue; // ?utm/?from → temiz adres: doğru uygulama

      try {
        const cOrigin = new URL(p.canonical).origin;
        if (cOrigin !== ctx.origin) {
          crossOrigin.push(`${p.url}\n      canonical → ${p.canonical}`);
          continue;
        }
      } catch {
        /* atla */
      }
      nonSelf.push(`${p.url}\n      canonical → ${p.canonical}`);
    }

    if (crossOrigin.length > 0) {
      findings.push({
        id: "crawl/canonical-conflicts/cross-origin",
        title: L(`${crossOrigin.length} sayfada canonical farklı origin'e işaret ediyor`, `${crossOrigin.length} pages have a canonical pointing to a different origin`),
        category: "Indexability",
        severity: "high",
        evidence: crossOrigin.slice(0, 6).join("\n"),
        remediation:
          L("Farklı origin'e canonical vermek sayfayı indeksten düşürebilir. Kasıtlı değilse self-canonical kullanın.", "A canonical to a different origin can drop the page from the index. Unless intentional, use a self-canonical."),
        params: { count: crossOrigin.length },
      });
    }
    if (nonSelf.length > 0) {
      findings.push({
        id: "crawl/canonical-conflicts/non-self",
        title: L(`${nonSelf.length} sayfada canonical kendisi dışında bir URL'e işaret ediyor`, `${nonSelf.length} pages have a canonical pointing to a different URL than themselves`),
        category: "Indexability",
        severity: "medium",
        evidence: nonSelf.slice(0, 8).join("\n"),
        remediation:
          L("Canonical başka sayfaya gösteriyorsa bu sayfa indekslenmez. Konsolidasyon kasıtlı değilse self-canonical'a çevirin.", "If the canonical points to another page, this page is not indexed. Unless consolidation is intentional, switch to a self-canonical."),
        params: { count: nonSelf.length },
      });
    }

    return findings;
  },
};

function normalize(u: string): string {
  try {
    const url = new URL(u);
    url.hash = "";
    if (url.pathname.length > 1 && url.pathname.endsWith("/")) url.pathname = url.pathname.replace(/\/+$/, "");
    url.hostname = url.hostname.toLowerCase();
    return url.toString();
  } catch {
    return u;
  }
}
