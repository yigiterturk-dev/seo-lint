import type { LiveRule } from "../core/rule.js";
import type { Finding } from "../core/finding.js";
import { L } from "../core/i18n.js";

/**
 * <title> ve meta description varlığı + uzunluk kontrolü.
 * title: 10-60 karakter ideal; description: 50-160 karakter ideal.
 */
export const titleMetaRule: LiveRule = {
  kind: "live",
  id: "live/title-meta",
  title: "Title & meta description",
  category: "On-Page",
  run(ctx): Finding[] {
    const findings: Finding[] = [];
    const titleEl = ctx.root.querySelector("head title") || ctx.root.querySelector("title");
    const title = titleEl?.text?.trim() ?? "";

    if (!title) {
      findings.push({
        id: "live/title-meta/no-title",
        title: L("Sayfa <title> etiketi yok", "Page has no <title> tag"),
        category: "On-Page",
        severity: "critical",
        evidence: L("HTML <head> içinde <title> bulunamadı ya da boş.", "<title> is missing or empty in the HTML <head>."),
        remediation: L("Her sayfaya benzersiz, 10-60 karakter arası açıklayıcı bir <title> ekleyin.", "Give every page a unique, descriptive <title> of 10-60 characters."),
      });
    } else if (title.length < 10) {
      findings.push({
        id: "live/title-meta/title-short",
        title: L(`Title çok kısa (${title.length} karakter)`, `Title too short (${title.length} characters)`),
        category: "On-Page",
        severity: "medium",
        evidence: `<title>${title}</title>`,
        remediation: L("Title'ı 10-60 karakter arasında, anahtar kelime içerecek şekilde genişletin.", "Expand the title to 10-60 characters and include your target keyword."),
      });
    } else if (title.length > 65) {
      findings.push({
        id: "live/title-meta/title-long",
        title: L(`Title çok uzun (${title.length} karakter, SERP'te kesilir)`, `Title too long (${title.length} characters, truncated in search results)`),
        category: "On-Page",
        severity: "low",
        evidence: `<title>${title.slice(0, 80)}…</title>`,
        remediation: L("Title'ı ~60 karaktere indirin; Google ~600px sonrası keser.", "Shorten the title to ~60 characters; Google truncates after ~600px."),
      });
    }

    const descEl = ctx.root.querySelector('meta[name="description"]');
    const desc = descEl?.getAttribute("content")?.trim() ?? "";
    if (!descEl || !desc) {
      findings.push({
        id: "live/title-meta/no-description",
        title: L("Meta description yok", "No meta description"),
        category: "On-Page",
        severity: "high",
        evidence: L('<meta name="description"> bulunamadı ya da içeriği boş.', '<meta name="description"> is missing or empty.'),
        remediation: L("50-160 karakter arası, tıklamayı teşvik eden benzersiz bir meta description ekleyin.", "Add a unique, click-worthy meta description of 50-160 characters."),
      });
    } else if (desc.length < 50) {
      findings.push({
        id: "live/title-meta/description-short",
        title: L(`Meta description çok kısa (${desc.length} karakter)`, `Meta description too short (${desc.length} characters)`),
        category: "On-Page",
        severity: "low",
        evidence: desc,
        remediation: L("Açıklamayı 50-160 karakter aralığına çıkarın.", "Expand the description to 50-160 characters."),
      });
    } else if (desc.length > 165) {
      findings.push({
        id: "live/title-meta/description-long",
        title: L(`Meta description çok uzun (${desc.length} karakter)`, `Meta description too long (${desc.length} characters)`),
        category: "On-Page",
        severity: "low",
        evidence: desc.slice(0, 100) + "…",
        remediation: L("Açıklamayı ~155 karaktere indirin; fazlası SERP'te kesilir.", "Shorten the description to ~155 characters; the rest is truncated in search results."),
      });
    }

    return findings;
  },
};
