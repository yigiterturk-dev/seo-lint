import type { Finding } from "../core/finding.js";
import type { CrawlData, CrawledPage } from "../crawl/types.js";
import { L } from "../core/i18n.js";

/**
 * DERİN kapsam toplayıcı — mevcut crawl kurallarının üstüne, "her şeyi biliyoruz"
 * hissi için crawl-geneli sayımlar. Mevcut kuralları TEKRAR ETMEZ; onların
 * kaçırdığı site-geneli metrikleri (alt kapsama oranı, a11y sayıları) + tek bakışta
 * ölçüm özeti üretir. Özet finding'i INFO (ceza 0) → skoru bozmaz.
 */

function hasAccessibleName(el: any): boolean {
  const text = (el.text || "").trim();
  if (text) return true;
  const aria = el.getAttribute("aria-label");
  if (aria && aria.trim()) return true;
  if (el.getAttribute("aria-labelledby")) return true;
  if (el.getAttribute("title")) return true;
  // görsel alt'ı da isim sağlar
  const img = el.querySelector?.("img[alt]");
  if (img && (img.getAttribute("alt") || "").trim()) return true;
  return false;
}

function inputHasLabel(input: any, page: CrawledPage): boolean {
  const type = (input.getAttribute("type") || "").toLowerCase();
  if (["hidden", "submit", "button", "reset", "image"].includes(type)) return true;
  if (input.getAttribute("aria-label") || input.getAttribute("aria-labelledby") || input.getAttribute("title"))
    return true;
  if (input.hasAttribute("hidden") || input.closest?.('[aria-hidden="true"]')) return true; // erişilebilirlik ağacında yok (honeypot)
  if (input.closest?.("label")) return true; // <label>Ad <input></label>: örtük etiket, geçerli
  const id = input.getAttribute("id");
  if (id) {
    const esc = id.replace(/["\\]/g, "\\$&");
    if (page.root.querySelector(`label[for="${esc}"]`)) return true;
  }
  return false;
}

export interface DeepCoverage {
  pages: number;
  images: number;
  imagesNoAlt: number;
  altCoveragePct: number | null;
  worstHtmlKb: number;
  worstHtmlKbPage: string;
  worstDom: number;
  worstDomPage: string;
  internalLinksTotal: number;
  externalLinksTotal: number;
  formFieldsNoLabel: number;
  linksNoName: number;
}

/** Crawl verisinden kapsam metriklerini toplar (saf sayım). */
export function collectCoverage(ctx: CrawlData): DeepCoverage {
  let images = 0;
  let imagesNoAlt = 0;
  let worstHtmlKb = 0;
  let worstHtmlKbPage = "";
  let worstDom = 0;
  let worstDomPage = "";
  let internalLinksTotal = 0;
  let externalLinksTotal = 0;
  let formFieldsNoLabel = 0;
  let linksNoName = 0;

  for (const p of ctx.pages) {
    const imgs = p.root.querySelectorAll("img");
    for (const img of imgs) {
      images++;
      const alt = img.getAttribute("alt");
      const role = (img.getAttribute("role") || "").toLowerCase();
      const ariaHidden = img.getAttribute("aria-hidden") === "true";
      // alt="" (bilinçli dekoratif) ve aria-hidden kabul edilir
      if (alt === null && role !== "presentation" && !ariaHidden) imagesNoAlt++;
    }
    const kb = Math.round(p.bytes / 1024);
    if (kb > worstHtmlKb) {
      worstHtmlKb = kb;
      worstHtmlKbPage = p.url;
    }
    const dom = p.root.querySelectorAll("*").length;
    if (dom > worstDom) {
      worstDom = dom;
      worstDomPage = p.url;
    }
    internalLinksTotal += p.internalLinks.length;
    externalLinksTotal += p.externalLinks.length;

    for (const input of p.root.querySelectorAll("input, select, textarea")) {
      if (!inputHasLabel(input, p)) formFieldsNoLabel++;
    }
    for (const a of p.root.querySelectorAll("a[href]")) {
      if (!hasAccessibleName(a)) linksNoName++;
    }
  }

  const altCoveragePct = images > 0 ? Math.round(((images - imagesNoAlt) / images) * 100) : null;
  return {
    pages: ctx.pages.length,
    images,
    imagesNoAlt,
    altCoveragePct,
    worstHtmlKb,
    worstHtmlKbPage,
    worstDom,
    worstDomPage,
    internalLinksTotal,
    externalLinksTotal,
    formFieldsNoLabel,
    linksNoName,
  };
}

/** Kapsam metriklerini bulgulara çevirir (saf). */
export function coverageFindings(cov: DeepCoverage): Finding[] {
  const findings: Finding[] = [];

  // Site-geneli alt kapsama (mevcut kurallar tek-sayfa alt bakar; bu crawl-geneli oran)
  if (cov.images > 0 && cov.imagesNoAlt > 0) {
    const ratio = cov.imagesNoAlt / cov.images;
    findings.push({
      id: "deep/aggregate/alt-coverage",
      title: L(`${cov.imagesNoAlt}/${cov.images} görselde alt metni yok (kapsama %${cov.altCoveragePct})`, `${cov.imagesNoAlt}/${cov.images} images have no alt text (${cov.altCoveragePct}% coverage)`),
      category: "Images",
      severity: ratio > 0.3 ? "medium" : "low",
      evidence: L(`Crawl genelinde ${cov.images} görselden ${cov.imagesNoAlt} tanesinde alt yok. Alt metni hem erişilebilirlik hem Google Görseller sıralaması için gerekli.`, `${cov.imagesNoAlt} of ${cov.images} images across the crawl have no alt. Alt text is needed for both accessibility and Google Images ranking.`),
      remediation:
        L('Bilgi taşıyan her görsele açıklayıcı alt ekleyin; tamamen dekoratif olanlara alt="" verin.', 'Add descriptive alt text to every informative image; give purely decorative ones alt="".'),
    });
  }

  // Crawl-geneli a11y — form label
  if (cov.formFieldsNoLabel > 0) {
    findings.push({
      id: "deep/aggregate/form-no-label",
      title: L(`${cov.formFieldsNoLabel} form alanında label/aria-label yok`, `${cov.formFieldsNoLabel} form fields have no label/aria-label`),
      category: "Erişilebilirlik",
      severity: cov.formFieldsNoLabel > 5 ? "medium" : "low",
      evidence: L(`Crawl genelinde ${cov.formFieldsNoLabel} input/select/textarea erişilebilir isimsiz. Ekran okuyucular alanı okuyamaz; form dönüşümü de düşer.`, `${cov.formFieldsNoLabel} input/select/textarea elements across the crawl have no accessible name. Screen readers can't announce them, and form conversion drops.`),
      remediation: L("Her form alanına görünür <label for> veya aria-label verin.", "Give every form field a visible <label for> or an aria-label."),
    });
  }

  // Crawl-geneli a11y — link erişilebilir isim
  if (cov.linksNoName > 0) {
    findings.push({
      id: "deep/aggregate/link-no-name",
      title: L(`${cov.linksNoName} bağlantının erişilebilir adı yok`, `${cov.linksNoName} links have no accessible name`),
      category: "Erişilebilirlik",
      severity: cov.linksNoName > 8 ? "medium" : "low",
      evidence: L(`Crawl genelinde ${cov.linksNoName} <a> öğesinde metin/aria-label/başlık yok (ör. ikon-link). Ekran okuyucu "link" der; SEO anchor sinyali de kaybolur.`, `${cov.linksNoName} <a> elements across the crawl have no text/aria-label/title (e.g. icon links). Screen readers just say "link", and the SEO anchor signal is lost.`),
      remediation: L("İkon/boş linklere aria-label veya görünür metin ekleyin.", "Add an aria-label or visible text to icon/empty links."),
    });
  }

  // Tek bakışta ölçüm özeti — INFO (ceza 0), "her şeyi ölçtük" paneli.
  findings.push({
    id: "deep/aggregate/coverage-summary",
    title: L(`Kapsam: ${cov.pages} sayfa · ${cov.images} görsel (alt %${cov.altCoveragePct ?? "—"}) · en büyük HTML ${cov.worstHtmlKb}KB · en büyük DOM ${cov.worstDom} eleman`, `Coverage: ${cov.pages} pages · ${cov.images} images (alt ${cov.altCoveragePct ?? "—"}%) · largest HTML ${cov.worstHtmlKb}KB · largest DOM ${cov.worstDom} elements`),
    category: "Performance",
    severity: "info",
    evidence: L(
      `Taranan sayfa: ${cov.pages}
Görsel: ${cov.images} (alt yok: ${cov.imagesNoAlt}, kapsama %${cov.altCoveragePct ?? "—"})
En büyük HTML dokümanı: ${cov.worstHtmlKb} KB → ${cov.worstHtmlKbPage}
En büyük DOM: ${cov.worstDom} eleman → ${cov.worstDomPage}
İç link (toplam): ${cov.internalLinksTotal} · Dış link (toplam): ${cov.externalLinksTotal}
Form alanı (label'sız): ${cov.formFieldsNoLabel} · Link (isimsiz): ${cov.linksNoName}`,
      `Pages crawled: ${cov.pages}
Images: ${cov.images} (no alt: ${cov.imagesNoAlt}, coverage ${cov.altCoveragePct ?? "—"}%)
Largest HTML document: ${cov.worstHtmlKb} KB → ${cov.worstHtmlKbPage}
Largest DOM: ${cov.worstDom} elements → ${cov.worstDomPage}
Internal links (total): ${cov.internalLinksTotal} · External links (total): ${cov.externalLinksTotal}
Form fields (unlabeled): ${cov.formFieldsNoLabel} · Links (unnamed): ${cov.linksNoName}`,
    ),
    remediation: L("Bu blok bilgilendirmedir; skoru etkilemez. İlgili sorunlar yukarıdaki kategori bulgularında ayrıca puanlanır.", "Informational; does not affect the score. Related issues are scored separately in the category findings above."),
  });

  return findings;
}
