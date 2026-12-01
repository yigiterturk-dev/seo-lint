import type { LiveRule } from "../core/rule.js";
import type { Finding } from "../core/finding.js";
import { L } from "../core/i18n.js";

/**
 * Open Graph + Twitter Card etiketleri.
 * Zorunlu OG: og:title, og:description, og:image, og:type, og:url.
 * Twitter: twitter:card.
 */
export const socialRule: LiveRule = {
  kind: "live",
  id: "live/social",
  title: "Open Graph & Twitter Card",
  category: "Social",
  run(ctx): Finding[] {
    const findings: Finding[] = [];
    const get = (prop: string) =>
      ctx.root.querySelector(`meta[property="${prop}"]`)?.getAttribute("content")?.trim() ||
      ctx.root.querySelector(`meta[name="${prop}"]`)?.getAttribute("content")?.trim() ||
      "";

    const ogTitle = get("og:title");
    const ogDesc = get("og:description");
    const ogImage = get("og:image");
    const missingOg: string[] = [];
    if (!ogTitle) missingOg.push("og:title");
    if (!ogDesc) missingOg.push("og:description");
    if (!ogImage) missingOg.push("og:image");

    if (missingOg.length === 3) {
      findings.push({
        id: "live/social/no-og",
        title: L("Open Graph etiketleri hiç yok", "No Open Graph tags"),
        category: "Social",
        severity: "medium",
        evidence: L("og:title, og:description, og:image — hiçbiri yok. Sosyal paylaşımlarda çıplak link görünür.", "og:title, og:description, og:image: none present. Social shares show a bare link."),
        remediation: L("En az og:title, og:description, og:image, og:url ekleyin (Next metadata `openGraph`).", "Add at least og:title, og:description, og:image, og:url (Next metadata `openGraph`)."),
      });
    } else if (missingOg.length > 0) {
      findings.push({
        id: "live/social/partial-og",
        title: L(`Eksik OG etiketleri: ${missingOg.join(", ")}`, `Missing OG tags: ${missingOg.join(", ")}`),
        category: "Social",
        severity: "low",
        evidence: L(`Mevcut: ${[ogTitle && "og:title", ogDesc && "og:description", ogImage && "og:image"].filter(Boolean).join(", ") || "yok"}`, `Present: ${[ogTitle && "og:title", ogDesc && "og:description", ogImage && "og:image"].filter(Boolean).join(", ") || "none"}`),
        remediation: L(`Eksik OG alanlarını tamamlayın: ${missingOg.join(", ")}.`, `Fill in the missing OG fields: ${missingOg.join(", ")}.`),
      });
    }

    const twCard = get("twitter:card");
    if (!twCard) {
      findings.push({
        id: "live/social/no-twitter",
        title: L("Twitter Card etiketi yok", "No Twitter Card tag"),
        category: "Social",
        severity: "low",
        evidence: L('twitter:card bulunamadı.', 'twitter:card not found.'),
        remediation: L('`twitter:card` (ör. summary_large_image) ve twitter:title/description/image ekleyin.', 'Add `twitter:card` (e.g. summary_large_image) and twitter:title/description/image.'),
      });
    }

    return findings;
  },
};
