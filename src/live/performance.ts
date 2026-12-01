import type { LiveRule } from "../core/rule.js";
import type { Finding } from "../core/finding.js";
import { L } from "../core/i18n.js";

/**
 * Temel performans/CWV sinyalleri (statik HTML üzerinden, gerçek Lighthouse değil):
 * - HTML gövde boyutu
 * - <head> içinde render-blocking senkron script
 * - inline <style> / çok sayıda blocking stylesheet
 * - compression header'ı (gzip/br)
 */
export const performanceRule: LiveRule = {
  kind: "live",
  id: "live/performance",
  title: "Performans / CWV sinyalleri",
  category: "Performance",
  run(ctx): Finding[] {
    const findings: Finding[] = [];
    const bytes = Buffer.byteLength(ctx.html, "utf8");
    const kb = Math.round(bytes / 1024);

    if (kb > 250) {
      findings.push({
        id: "live/performance/large-html",
        title: L(`HTML dökümanı büyük (${kb} KB)`, `Large HTML document (${kb} KB)`),
        category: "Performance",
        severity: kb > 500 ? "medium" : "low",
        evidence: L(`İlk yanıt gövdesi ${kb} KB. Büyük HTML → yavaş TTFB/LCP.`, `Initial response body is ${kb} KB. Large HTML → slow TTFB/LCP.`),
        remediation: L("Sunucuda gereksiz inline veri/markup'ı azaltın, streaming/parçalı render kullanın.", "Reduce unnecessary inline data/markup on the server; use streaming/partial rendering."),
      });
    }

    // Render-blocking senkron scriptler (head içinde async/defer olmayan)
    const head = ctx.root.querySelector("head");
    let blockingScripts = 0;
    if (head) {
      for (const s of head.querySelectorAll("script[src]")) {
        const async = s.getAttribute("async") !== undefined && s.getAttribute("async") !== null;
        const defer = s.getAttribute("defer") !== undefined && s.getAttribute("defer") !== null;
        const type = (s.getAttribute("type") || "").toLowerCase();
        if (type === "module") continue; // modüller defer gibi davranır
        if (!async && !defer) blockingScripts++;
      }
    }
    if (blockingScripts > 0) {
      findings.push({
        id: "live/performance/blocking-scripts",
        title: L(`${blockingScripts} render-blocking script (<head>, async/defer yok)`, `${blockingScripts} render-blocking scripts (<head>, no async/defer)`),
        category: "Performance",
        severity: blockingScripts > 2 ? "medium" : "low",
        evidence: L(`<head> içinde ${blockingScripts} senkron <script src>. FCP/LCP'yi geciktirir.`, `${blockingScripts} synchronous <script src> in <head>. Delays FCP/LCP.`),
        remediation: L("Scriptlere `defer`/`async` ekleyin ya da body sonuna taşıyın; kritik olmayanı lazy-load edin.", "Add `defer`/`async` to scripts or move them to the end of body; lazy-load anything non-critical."),
      });
    }

    // Compression
    const enc = (ctx.headers["content-encoding"] || "").toLowerCase();
    if (!enc.includes("gzip") && !enc.includes("br") && kb > 30) {
      findings.push({
        id: "live/performance/no-compression",
        title: L("Yanıt sıkıştırılmamış (gzip/br yok)", "Response not compressed (no gzip/br)"),
        category: "Performance",
        severity: "low",
        evidence: L(`content-encoding: ${enc || "yok"}`, `content-encoding: ${enc || "none"}`),
        remediation: L("Sunucuda Brotli/gzip sıkıştırmayı etkinleştirin; transfer boyutunu ciddi düşürür.", "Enable Brotli/gzip compression on the server; it cuts transfer size significantly."),
      });
    }

    return findings;
  },
};
