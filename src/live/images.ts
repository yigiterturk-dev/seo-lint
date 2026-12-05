import type { LiveRule } from "../core/rule.js";
import type { Finding } from "../core/finding.js";
import { L } from "../core/i18n.js";


/** Görsel yerini önceden ayırıyor mu: width+height özniteliği, aspect-ratio ya da satır içi sabit width+height (React style). */
export function reservesSpace(img: { getAttribute(n: string): string | undefined | null }): boolean {
  if (img.getAttribute("width") && img.getAttribute("height")) return true;
  const style = (img.getAttribute("style") || "").toLowerCase();
  return style.includes("aspect-ratio") || (/(^|;)\s*width\s*:\s*\d/.test(style) && /(^|;)\s*height\s*:\s*\d/.test(style));
}

/**
 * Canlı HTML'de görsel alt kapsamı + width/height eksikliği (CLS riski).
 */
export const imagesRule: LiveRule = {
  kind: "live",
  id: "live/images",
  title: "Görsel alt kapsamı & CLS (width/height)",
  category: "Images",
  run(ctx): Finding[] {
    const findings: Finding[] = [];
    const imgs = ctx.root.querySelectorAll("img");
    if (imgs.length === 0) return findings;

    let noAlt = 0;
    let noDim = 0;
    const noAltSamples: string[] = [];
    for (const img of imgs) {
      const alt = img.getAttribute("alt");
      const src = img.getAttribute("src") || img.getAttribute("data-src") || "";
      if (alt === undefined || alt === null) {
        noAlt++;
        if (noAltSamples.length < 6) noAltSamples.push(src.slice(0, 80));
      }
      // srcset/next-image genelde style ile boyutlandırır; yine de klasik CLS sinyali:
      if (!reservesSpace(img)) {
        noDim++;
      }
    }

    if (noAlt > 0) {
      findings.push({
        id: "live/images/no-alt",
        title: L(`${noAlt}/${imgs.length} görselde alt attribute'u yok`, `${noAlt}/${imgs.length} images have no alt attribute`),
        category: "Images",
        severity: noAlt > imgs.length / 2 ? "high" : "medium",
        evidence: noAltSamples.map((s) => `src=${s}`).join("\n"),
        remediation: L("Her <img>'ye anlamlı alt metni verin (dekoratifse alt=\"\"). Erişilebilirlik + Google Images.", "Give every <img> meaningful alt text (alt=\"\" if decorative). Accessibility + Google Images."),
      });
    }
    if (noDim > 0) {
      findings.push({
        id: "live/images/no-dimensions",
        title: L(`${noDim}/${imgs.length} görselde width/height yok (CLS riski)`, `${noDim}/${imgs.length} images lack width/height (CLS risk)`),
        category: "Performance",
        severity: noDim > imgs.length / 2 ? "medium" : "low",
        evidence: L(`${noDim} görselde açık boyut/aspect-ratio yok; layout shift'e (CLS) yol açabilir.`, `${noDim} images have no explicit size/aspect-ratio; this can cause layout shift (CLS).`),
        remediation: L("Görsellere width/height verin ya da aspect-ratio ile alan rezerve edin; next/image bunu otomatik yapar.", "Set width/height on images or reserve space with aspect-ratio; next/image does this automatically."),
      });
    }

    return findings;
  },
};
