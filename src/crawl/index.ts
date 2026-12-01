import type { CrawlRule } from "./types.js";
import { duplicateTitleRule } from "./duplicate-title.js";
import { duplicateDescriptionRule } from "./duplicate-description.js";
import { thinContentRule } from "./thin-content.js";
import { h1AuditRule } from "./h1-audit.js";
import { orphanPagesRule } from "./orphan-pages.js";
import { sitemapCoverageRule } from "./sitemap-coverage.js";
import { brokenLinksRule } from "./broken-links.js";
import { redirectChainsRule } from "./redirect-chains.js";
import { canonicalConflictsRule } from "./canonical-conflicts.js";
import { hreflangMatrixRule } from "./hreflang-matrix.js";
import { structuredDataTypesRule } from "./structured-data-types.js";
import { geoRule } from "./geo.js";
import { imageOptimizationRule } from "./image-optimization.js";
import { cwvLighthouseRule } from "./cwv-lighthouse.js";
import { perfSignalsRule } from "./perf-signals.js";

export const crawlRules: CrawlRule[] = [
  duplicateTitleRule,
  duplicateDescriptionRule,
  thinContentRule,
  h1AuditRule,
  orphanPagesRule,
  sitemapCoverageRule,
  brokenLinksRule,
  redirectChainsRule,
  canonicalConflictsRule,
  hreflangMatrixRule,
  structuredDataTypesRule,
  geoRule,
  imageOptimizationRule,
  cwvLighthouseRule,
  perfSignalsRule,
];

export type { CrawlRule, CrawlData, CrawledPage } from "./types.js";
