#!/usr/bin/env node
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { runDeepAudit } from "./deep/runner.js";
import { buildDeepHtml } from "./deep/report-html.js";
import { buildDeepJson } from "./deep/report-json.js";
import { buildDeepMarkdown } from "./deep/report-md.js";
import { SEVERITY_RANK, type Severity } from "./core/severity.js";

const HELP = `seo-lint <url> [options]

Crawls a site and reports technical SEO problems with evidence and fixes.

Options
  --pages <n>         max pages to crawl (default 25)
  --lang <en|tr>      language of findings (default en)
  --json              print the full report as JSON to stdout
  --html <file>       write a standalone HTML report
  --md <file>         write a Markdown report
  --fail-under <n>    exit 1 if overall score < n (for CI)
  --fail-on <sev>     exit 1 if any finding is at or above: critical|high|medium|low
  --no-external       skip PageSpeed Insights and backlink lookups (faster, offline-ish)
  --psi-key <key>     PageSpeed Insights API key (or env PSI_API_KEY)
  -h, --help          show this help
`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    pages: { type: "string", default: "25" },
    lang: { type: "string", default: "en" },
    json: { type: "boolean", default: false },
    html: { type: "string" },
    md: { type: "string" },
    "fail-under": { type: "string" },
    "fail-on": { type: "string" },
    "no-external": { type: "boolean", default: false },
    "psi-key": { type: "string" },
    help: { type: "boolean", short: "h", default: false },
  },
});

const url = positionals[0];
if (values.help || !url) {
  process.stdout.write(HELP);
  process.exit(url || values.help ? 0 : 2);
}

const failOn = values["fail-on"] as Severity | undefined;
if (failOn && !(failOn in SEVERITY_RANK)) {
  process.stderr.write(`--fail-on must be one of: critical, high, medium, low\n`);
  process.exit(2);
}
const failUnder = values["fail-under"] === undefined ? undefined : Number(values["fail-under"]);
if (failUnder !== undefined && !Number.isFinite(failUnder)) {
  process.stderr.write(`--fail-under must be a number\n`);
  process.exit(2);
}

const lang = values.lang === "tr" ? "tr" : "en";
const external = !values["no-external"];
const log = (s: string) => process.stderr.write(s + "\n");

log(`seo-lint: auditing ${url} (up to ${Math.max(1, Number(values.pages) || 25)} pages)…`);
let report;
try {
  report = await runDeepAudit(url, {
    maxPages: Math.max(1, Number(values.pages) || 25),
    lang,
    external,
    psiApiKey: values["psi-key"] || process.env.PSI_API_KEY,
  });
} catch (e) {
  log(`error: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(2);
}

if (values.html) writeFileSync(values.html, buildDeepHtml(report), "utf8");
if (values.md) writeFileSync(values.md, buildDeepMarkdown(report), "utf8");

if (values.json) {
  process.stdout.write(JSON.stringify(buildDeepJson(report), null, 2) + "\n");
} else {
  const s = report.score;
  const out: string[] = [];
  out.push(`\n${report.target.finalUrl}  score ${s.overall}/100 (${s.grade})  ·  ${report.crawl.pages} pages crawled`);
  for (const b of s.buckets) out.push(`  ${b.labelEn.padEnd(14)} ${String(b.score).padStart(3)}`);
  const sorted = [...report.findings].sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
  out.push("");
  for (const f of sorted) {
    if (f.severity === "info") continue;
    out.push(`${f.severity.toUpperCase().padEnd(8)} ${f.title}`);
    if (f.evidence) out.push(`         ${f.evidence.split("\n")[0].slice(0, 160)}`);
    if (f.remediation) out.push(`         fix: ${f.remediation.split("\n")[0].slice(0, 160)}`);
  }
  const n = (sev: Severity) => report.findings.filter((f) => f.severity === sev).length;
  out.push(`\n${n("critical")} critical · ${n("high")} high · ${n("medium")} medium · ${n("low")} low · ${n("info")} info`);
  process.stdout.write(out.join("\n") + "\n");
}

let failed = false;
if (failUnder !== undefined && report.score.overall < failUnder) {
  log(`fail: score ${report.score.overall} < ${failUnder}`);
  failed = true;
}
if (failOn) {
  const hit = report.findings.filter((f) => SEVERITY_RANK[f.severity] <= SEVERITY_RANK[failOn]);
  if (hit.length) {
    log(`fail: ${hit.length} finding(s) at ${failOn} or above`);
    failed = true;
  }
}
process.exit(failed ? 1 : 0);
