import type { LiveRule } from "../core/rule.js";
import type { Finding } from "../core/finding.js";
import { L } from "../core/i18n.js";

/**
 * Tek H1 kuralı + başlık hiyerarşisi (atlama var mı, ör. h2'den h4'e).
 */
export const headingsRule: LiveRule = {
  kind: "live",
  id: "live/headings",
  title: "Başlık yapısı (H1 / hiyerarşi)",
  category: "On-Page",
  run(ctx): Finding[] {
    const findings: Finding[] = [];
    const h1s = ctx.root.querySelectorAll("h1");

    if (h1s.length === 0) {
      findings.push({
        id: "live/headings/no-h1",
        title: L("Sayfada H1 yok", "Page has no H1"),
        category: "On-Page",
        severity: "high",
        evidence: L("HTML'de hiç <h1> etiketi bulunamadı.", "No <h1> tag found in the HTML."),
        remediation: L("Her sayfada sayfanın ana konusunu anlatan tek bir <h1> bulunsun.", "Each page should have a single <h1> describing its main topic."),
      });
    } else if (h1s.length > 1) {
      findings.push({
        id: "live/headings/multiple-h1",
        title: L(`Birden fazla H1 (${h1s.length} adet)`, `Multiple H1s (${h1s.length})`),
        category: "On-Page",
        severity: "medium",
        evidence: h1s.slice(0, 4).map((h) => `<h1>${h.text.trim().slice(0, 50)}</h1>`).join("\n"),
        remediation: L("Sayfa başına tek H1 tutun; diğerlerini H2/H3'e indirin.", "Keep one H1 per page; demote the others to H2/H3."),
      });
    }

    // Hiyerarşi atlaması
    const headings = ctx.root.querySelectorAll("h1,h2,h3,h4,h5,h6");
    let prev = 0;
    const jumps: string[] = [];
    for (const h of headings) {
      const level = Number(h.tagName.replace(/H/i, ""));
      if (prev > 0 && level > prev + 1) {
        jumps.push(`H${prev} → H${level}: "${h.text.trim().slice(0, 40)}"`);
      }
      prev = level;
    }
    if (jumps.length > 0) {
      findings.push({
        id: "live/headings/hierarchy-skip",
        title: L(`Başlık seviyesi atlanmış (${jumps.length} yer)`, `Skipped heading levels (${jumps.length} places)`),
        category: "On-Page",
        severity: "low",
        evidence: jumps.slice(0, 5).join("\n"),
        remediation: L("Başlık seviyelerini atlamadan (H2→H3→H4) sıralayın; erişilebilirlik ve içerik anlaşılırlığı için.", "Order heading levels without skipping (H2→H3→H4), for accessibility and content clarity."),
      });
    }

    return findings;
  },
};
