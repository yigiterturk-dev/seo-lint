import type { Finding } from "../core/finding.js";
import type { CrawlRule } from "./types.js";
import { L } from "../core/i18n.js";

const MODERN_FMT = /\.(webp|avif)(\?|#|$)/i;
const RASTER_FMT = /\.(jpe?g|png|gif|bmp|tiff?)(\?|#|$)/i;

/**
 * Crawl geneli görsel optimizasyonu:
 *  - modern format (WebP/AVIF) kullanılmayan raster görseller,
 *  - width/height eksik (CLS),
 *  - lazy-loading (loading="lazy") eksik.
 * live/images'i tekrar etmez (o tek sayfa + alt odaklı); bu crawl geneli + format odaklı.
 */
export const imageOptimizationRule: CrawlRule = {
  kind: "crawl",
  id: "crawl/images",
  title: "Görsel optimizasyonu (format/CLS/lazy) — crawl geneli",
  category: "Images",
  run(ctx): Finding[] {
    const findings: Finding[] = [];
    let total = 0;
    let legacyFormat = 0;
    let noDim = 0;
    let noLazy = 0;
    const legacySamples: string[] = [];

    for (const p of ctx.pages) {
      const imgs = p.root.querySelectorAll("img");
      imgs.forEach((img, idx) => {
        total++;
        const src = img.getAttribute("src") || img.getAttribute("data-src") || "";
        const srcset = img.getAttribute("srcset") || "";
        const w = img.getAttribute("width");
        const h = img.getAttribute("height");
        const style = img.getAttribute("style") || "";
        const loading = img.getAttribute("loading");

        const modern = MODERN_FMT.test(src) || MODERN_FMT.test(srcset);
        if (RASTER_FMT.test(src) && !modern) {
          legacyFormat++;
          if (legacySamples.length < 8) legacySamples.push(`${p.url} → ${src.slice(0, 80)}`);
        }
        if ((!w || !h) && !style.includes("aspect-ratio")) noDim++;
        // İlk görsel LCP olabilir; lazy olmaması normal. Sonrakiler lazy olmalı.
        if (idx > 0 && loading !== "lazy") noLazy++;
      });
    }

    if (total === 0) return findings;

    if (legacyFormat > 0) {
      findings.push({
        id: "crawl/images/legacy-format",
        title: L(`${legacyFormat}/${total} görsel eski formatta (WebP/AVIF değil)`, `${legacyFormat}/${total} images use legacy formats (not WebP/AVIF)`),
        category: "Images",
        severity: legacyFormat > total / 2 ? "medium" : "low",
        evidence: legacySamples.join("\n"),
        remediation:
          L("JPEG/PNG yerine WebP/AVIF sunun (%25-50 daha küçük). next/image otomatik dönüştürür; aksi halde <picture> ile modern format verin.", "Serve WebP/AVIF instead of JPEG/PNG (25-50% smaller). next/image converts automatically; otherwise use <picture> with a modern format."),
      });
    }
    if (noDim > 0) {
      findings.push({
        id: "crawl/images/no-dimensions",
        title: L(`${noDim}/${total} görselde width/height yok (CLS riski)`, `${noDim}/${total} images lack width/height (CLS risk)`),
        category: "Images",
        severity: noDim > total / 2 ? "medium" : "low",
        evidence: L(`Crawl genelinde ${noDim} görselde açık boyut/aspect-ratio yok; layout shift'e (CLS) yol açar.`, `${noDim} images across the crawl have no explicit size/aspect-ratio; this causes layout shift (CLS).`),
        remediation: L("Görsellere width/height ekleyin ya da aspect-ratio ile alan rezerve edin.", "Add width/height to images or reserve space with aspect-ratio."),
      });
    }
    if (noLazy > 3) {
      findings.push({
        id: "crawl/images/no-lazy",
        title: L(`${noLazy} fold-altı görselde loading="lazy" yok`, `${noLazy} below-the-fold images lack loading="lazy"`),
        category: "Images",
        severity: "low",
        evidence: L(`İlk görsel hariç ${noLazy} görselde lazy-loading yok; gereksiz erken indirme LCP'yi geciktirir.`, `${noLazy} images (excluding the first) are not lazy-loaded; unnecessary early downloads delay LCP.`),
        remediation: L('Fold altı görsellere loading="lazy" ekleyin (LCP görseline değil).', 'Add loading="lazy" to below-the-fold images (not to the LCP image).'),
      });
    }

    return findings;
  },
};
