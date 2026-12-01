import type { LiveRule } from "../core/rule.js";
import { titleMetaRule } from "./title-meta.js";
import { headingsRule } from "./headings.js";
import { indexabilityRule } from "./indexability.js";
import { socialRule } from "./social.js";
import { structuredDataRule } from "./structured-data.js";
import { hreflangRule } from "./hreflang.js";
import { imagesRule } from "./images.js";
import { crawlRule } from "./crawl.js";
import { linksRule } from "./links.js";
import { performanceRule } from "./performance.js";
import { a11yRule } from "./a11y.js";

export const liveRules: LiveRule[] = [
  titleMetaRule,
  headingsRule,
  indexabilityRule,
  socialRule,
  structuredDataRule,
  hreflangRule,
  imagesRule,
  crawlRule,
  linksRule,
  performanceRule,
  a11yRule,
];
