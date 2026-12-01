import type { DeepReport } from "./runner.js";
import { bucketForFinding, measurementLabel } from "./buckets.js";

/**
 * DERİN denetim JSON şeması — dış araçların ileride tüketebileceği kararlı yapı.
 * Her bulgu `bucket` (Seobility kovası) + `measurement` (gerçek ölçüm mü tahmin mi)
 * ile zenginleştirilir. Mevcut Finding alanları korunur (additive).
 */
export function buildDeepJson(report: DeepReport): unknown {
  return {
    tool: report.tool,
    mode: report.mode,
    version: report.version,
    generatedAt: report.generatedAt,
    target: report.target,
    crawl: report.crawl,
    score: {
      overall: report.score.overall,
      grade: report.score.grade,
      issues: report.score.issues,
      buckets: report.score.buckets.map((b) => ({
        key: b.key,
        labelEn: b.labelEn,
        score: b.score,
        grade: b.grade,
        counts: b.counts,
        findingCount: b.findings.length,
      })),
    },
    psi: report.psi,
    backlinks: report.backlinks,
    coverage: report.coverage,
    internalLinks: report.internalLinks,
    entity: report.entity,
    geo: report.geo,
    authority: report.authority,
    findings: report.findings.map((f) => ({
      ...f,
      bucket: bucketForFinding(f),
      measurement: measurementLabel(f.id),
    })),
  };
}
