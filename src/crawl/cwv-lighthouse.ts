import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import type { Finding } from "../core/finding.js";
import type { CrawlRule } from "./types.js";
import { L } from "../core/i18n.js";

/** Sistemde lighthouse çalıştırılabilir mi? (binary + bir Chrome). */
function findLighthouse(): string | null {
  for (const bin of ["lighthouse"]) {
    try {
      execFileSync("which", [bin], { stdio: "ignore" });
      return bin;
    } catch {
      /* devam */
    }
  }
  return null;
}

function hasChrome(): boolean {
  const candidates = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ];
  if (candidates.some((c) => existsSync(c))) return true;
  try {
    execFileSync("which", ["google-chrome"], { stdio: "ignore" });
    return true;
  } catch {
    /* yok */
  }
  return false;
}

function runLighthouse(bin: string, url: string): { lcp?: number; cls?: number; tbt?: number; inp?: number; perf?: number } | null {
  const res = spawnSync(
    bin,
    [url, "--only-categories=performance", "--output=json", "--quiet", '--chrome-flags=--headless=new --no-sandbox'],
    { encoding: "utf8", timeout: 90000, maxBuffer: 64 * 1024 * 1024 },
  );
  if (res.status !== 0 || !res.stdout) return null;
  try {
    const json = JSON.parse(res.stdout);
    const audits = json.audits || {};
    return {
      lcp: audits["largest-contentful-paint"]?.numericValue,
      cls: audits["cumulative-layout-shift"]?.numericValue,
      tbt: audits["total-blocking-time"]?.numericValue,
      // INP yalnızca bazı Lighthouse sürüm/akışlarında lab metriği olarak döner (genelde saha).
      inp:
        audits["interaction-to-next-paint"]?.numericValue ??
        audits["experimental-interaction-to-next-paint"]?.numericValue,
      perf: json.categories?.performance?.score != null ? json.categories.performance.score * 100 : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * CWV sinyalleri + opsiyonel gerçek Lighthouse.
 * Makinede lighthouse + headless Chrome varsa ana sayfada çalıştırıp gerçek
 * LCP/CLS/TBT döner; yoksa HTML kaynaklı sinyallerle nazikçe degrade eder (hard-fail YOK).
 */
export const cwvLighthouseRule: CrawlRule = {
  kind: "crawl",
  id: "crawl/cwv",
  title: "Core Web Vitals sinyalleri (+ opsiyonel Lighthouse)",
  category: "Performance",
  run(ctx): Finding[] {
    const findings: Finding[] = [];
    const home = ctx.pages[0];
    if (!home) return findings;

    const bin = process.env.SEO_LINT_NO_LIGHTHOUSE ? null : findLighthouse();
    if (bin && hasChrome()) {
      const lh = runLighthouse(bin, home.finalUrl);
      if (lh) {
        const lcp = lh.lcp != null ? Math.round(lh.lcp) : null;
        const cls = lh.cls != null ? Number(lh.cls.toFixed(3)) : null;
        const tbt = lh.tbt != null ? Math.round(lh.tbt) : null;
        const inp = lh.inp != null ? Math.round(lh.inp) : null;
        const perf = lh.perf != null ? Math.round(lh.perf) : null;
        // Gerçek metrik → eşiklere göre severity
        let sev: Finding["severity"] = "info";
        if ((lcp != null && lcp > 4000) || (cls != null && cls > 0.25) || (inp != null && inp > 500)) sev = "high";
        else if ((lcp != null && lcp > 2500) || (cls != null && cls > 0.1) || (tbt != null && tbt > 300) || (inp != null && inp > 200)) sev = "medium";
        const inpLabel = inp != null ? `${inp}ms` : `~TBT ${tbt ?? "?"}ms (proxy)`;
        findings.push({
          id: "crawl/cwv/lighthouse",
          title: `Lighthouse (lab): LCP ${lcp ?? "?"}ms · CLS ${cls ?? "?"} · INP ${inpLabel} · TBT ${tbt ?? "?"}ms · Perf ${perf ?? "?"}`,
          category: "Performance",
          severity: sev,
          evidence: L(`Gerçek Lighthouse lab ölçümü (${home.finalUrl}).\nLCP: ${lcp}ms (hedef <2500)\nCLS: ${cls} (hedef <0.1)\nINP: ${inp != null ? inp + "ms (lab)" : "lab'da yok — TBT " + tbt + "ms proxy"} (hedef <200)\nTBT: ${tbt}ms (hedef <200)\nPerf skoru: ${perf}/100`, `Real Lighthouse lab measurement (${home.finalUrl}).\nLCP: ${lcp}ms (target <2500)\nCLS: ${cls} (target <0.1)\nINP: ${inp != null ? inp + "ms (lab)" : "not in lab — TBT " + tbt + "ms proxy"} (target <200)\nTBT: ${tbt}ms (target <200)\nPerf score: ${perf}/100`),
          remediation:
            L("LCP için ana görseli önceden yükleyin, CLS için boyut rezerve edin, TBT/INP için JS'i bölün. INP saha verisi için CrUX/GSC kullanın.", "Preload the hero image for LCP, reserve space for CLS, split JS for TBT/INP. Use CrUX/GSC for INP field data."),
        });
        return findings;
      }
    }

    // Degrade: HTML kaynaklı sinyaller
    findings.push({
      id: "crawl/cwv/no-lighthouse",
      title: L("Gerçek Lighthouse çalıştırılamadı — HTML sinyalleri kullanıldı", "Lighthouse could not run; HTML signals used instead"),
      category: "Performance",
      severity: "info",
      evidence: bin
        ? L("lighthouse bulundu ama headless Chrome yok/çalışmadı.", "lighthouse found but headless Chrome is missing or failed.")
        : L("Makinede `lighthouse` binary'si yok. `npm i -g lighthouse` + Chrome ile gerçek LCP/CLS/TBT ölçülür.", "No `lighthouse` binary on the host. Real LCP/CLS/TBT needs `npm i -g lighthouse` + Chrome."),
      remediation:
        L("Gerçek CWV için Lighthouse+Chrome kurun ya da Google CrUX/PageSpeed API kullanın. Şimdilik HTML boyutu/blocking script sinyalleri (live/performance) geçerli.", "For real Core Web Vitals install Lighthouse+Chrome or use the Google CrUX/PageSpeed API. HTML size/blocking-script signals (live/performance) apply meanwhile."),
    });
    return findings;
  },
};
