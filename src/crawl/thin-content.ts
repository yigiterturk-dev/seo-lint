import type { Finding } from "../core/finding.js";
import type { CrawlRule } from "./types.js";
import { L } from "../core/i18n.js";
import { isIndexable } from "./indexable.js";

const THIN_WORDS = 200;

/** Düşük kelime sayılı (ince) sayfalar. */
export const thinContentRule: CrawlRule = {
  kind: "crawl",
  id: "crawl/thin-content",
  title: "İnce içerik (düşük kelime sayısı)",
  category: "On-Page",
  run(ctx): Finding[] {
    const findings: Finding[] = [];
    const thin = ctx.pages.filter((p) => isIndexable(p) && p.wordCount < THIN_WORDS);
    if (thin.length === 0) return findings;

    const evidence = thin
      .slice(0, 8)
      .map((p) => L(`${p.wordCount} kelime → ${p.url}`, `${p.wordCount} words → ${p.url}`))
      .join("\n");
    findings.push({
      id: "crawl/thin-content/low-words",
      title: L(`${thin.length} sayfada ince içerik (<${THIN_WORDS} kelime)`, `${thin.length} pages with thin content (<${THIN_WORDS} words)`),
      category: "On-Page",
      severity: thin.length > ctx.pages.length / 2 ? "medium" : "low",
      evidence,
      remediation:
        L("İnce sayfalara özgün, derin içerik ekleyin ya da düşük değerli sayfaları birleştirin/noindex yapın. E-E-A-T ve AI alıntı olasılığını artırır.", "Add original, in-depth content to thin pages, or merge/noindex low-value pages. Improves E-E-A-T and AI citation odds."),
    });
    return findings;
  },
};
