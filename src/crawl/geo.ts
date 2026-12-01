import type { Finding } from "../core/finding.js";
import type { CrawlRule } from "./types.js";
import type { CrawledPage } from "./types.js";
import { L } from "../core/i18n.js";

/** Soru biçimli başlık tespiti (GEO / AI Overviews için ana sinyal). */
const QUESTION_RE = /(\?|^(nedir|nasıl|neden|ne zaman|nerede|kim|hangi|kaç|mı|mi|mu|mü)\b|\b(what|how|why|when|where|who|which|can|does|is|are)\b)/i;

function questionHeadings(page: CrawledPage): string[] {
  const hs = page.root.querySelectorAll("h2,h3");
  return hs.map((h) => h.text.trim()).filter((t) => t.length > 8 && QUESTION_RE.test(t));
}

/**
 * GEO / AI-Overviews hazırlığı (yeni kategori: AI/GEO).
 * Sinyaller: llms.txt, soru biçimli başlıklar, cevaplanabilir pasajlar, net entity/Organization schema.
 * ChatGPT / Perplexity / Google AI Overviews alıntılanabilirliği için.
 */
export const geoRule: CrawlRule = {
  kind: "crawl",
  id: "crawl/geo",
  title: "GEO / AI-Overviews hazırlık sinyalleri",
  category: "AI/GEO",
  run(ctx): Finding[] {
    const findings: Finding[] = [];

    // 1) llms.txt
    if (!ctx.llmsTxt) {
      findings.push({
        id: "crawl/geo/no-llms-txt",
        title: L("llms.txt yok", "No llms.txt"),
        category: "AI/GEO",
        severity: "low",
        evidence: L(`${ctx.origin}/llms.txt → bulunamadı (404).`, `${ctx.origin}/llms.txt → not found (404).`),
        remediation:
          L("Kök dizine bir /llms.txt ekleyin: markanızı, ana sayfaları ve özet bilgiyi Markdown olarak listeleyin. AI motorlarının siteyi doğru özetlemesine yardımcı olur.", "Add a /llms.txt at the root listing your brand, key pages and a summary in Markdown. It helps AI engines summarize your site accurately."),
        snippet:
          "# Marka Adı\n\n> Tek cümlelik ne yaptığınız.\n\n## Önemli sayfalar\n- [Ürün](https://example.com/urun): kısa açıklama\n- [Fiyatlandırma](https://example.com/fiyat)\n",
      });
    }

    // 2) Soru biçimli başlıklar (cevaplanabilir içerik sinyali)
    const pagesWithQ = ctx.pages.filter((p) => p.ok && questionHeadings(p).length > 0);
    if (ctx.pages.length >= 3 && pagesWithQ.length === 0) {
      findings.push({
        id: "crawl/geo/no-question-headings",
        title: L("Hiçbir sayfada soru biçimli başlık yok", "No question-style headings on any page"),
        category: "AI/GEO",
        severity: "low",
        evidence: L(`Taranan ${ctx.pages.length} sayfada 'nedir/nasıl/neden…' türü H2/H3 başlık bulunamadı.`, `No 'what/how/why…' style H2/H3 headings found across ${ctx.pages.length} crawled pages.`),
        remediation:
          L("Kullanıcıların sorduğu soruları başlık yapıp hemen altında net cevap verin. AI motorları bu 'soru→cevap' pasajlarını alıntılar.", "Turn the questions users ask into headings and answer them directly below. AI engines quote these question→answer passages."),
      });
    }

    // 3) Cevaplanabilir pasaj: soru başlığı olan sayfalarda yeterli metin var mı
    const answerable = pagesWithQ.filter((p) => p.wordCount >= 120);

    // 4) Entity/Organization schema (structured-data-types ile örtüşmeyi bilgi olarak veririz)
    const hasOrg = ctx.pages.some((p) =>
      p.root
        .querySelectorAll('script[type="application/ld+json"]')
        .some((b) => /"@type"\s*:\s*"?Organization/i.test(b.text)),
    );

    // Özet skor sinyali (info) — elite dashboard için makine okunur
    const signals = [
      L(`llms.txt: ${ctx.llmsTxt ? "var" : "yok"}`, `llms.txt: ${ctx.llmsTxt ? "yes" : "no"}`),
      L(`soru başlıklı sayfa: ${pagesWithQ.length}/${ctx.pages.length}`, `pages with question headings: ${pagesWithQ.length}/${ctx.pages.length}`),
      L(`cevaplanabilir pasaj: ${answerable.length}`, `answerable passages: ${answerable.length}`),
      L(`Organization entity schema: ${hasOrg ? "var" : "yok"}`, `Organization entity schema: ${hasOrg ? "yes" : "no"}`),
    ];
    findings.push({
      id: "crawl/geo/summary",
      title: L("GEO hazırlık özeti", "GEO (AI search) readiness summary"),
      category: "AI/GEO",
      severity: "info",
      evidence: signals.join("\n"),
      remediation:
        L("AI alıntılanabilirliği için: net entity schema, soru→cevap yapısı, özgün/faktüel pasajlar ve llms.txt bir arada güçlüdür.", "For AI citability, combine clear entity schema, question→answer structure, original/factual passages and llms.txt."),
    });

    return findings;
  },
};
