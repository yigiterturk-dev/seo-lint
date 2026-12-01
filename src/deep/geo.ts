import type { CrawlData } from "../crawl/types.js";

export interface GeoReport {
  score: number;
  llmsTxt: { present: boolean; status: number | null };
  questionHeadingPages: number;
  answerablePages: number;
  entitySchemaPresent: boolean;
  citationCandidates: Array<{ url: string; text: string; words: number }>;
  recommendations: string[];
}

const question = /(\?|^(nedir|nasıl|neden|ne zaman|nerede|kim|hangi|kaç|mı|mi|mu|mü)\b|\b(what|how|why|when|where|who|which|can|does|is|are)\b)/i;

export function collectGeoReport(ctx: CrawlData): GeoReport {
  let questionHeadingPages = 0;
  let answerablePages = 0;
  const citationCandidates: Array<{ url: string; text: string; words: number }> = [];
  for (const page of ctx.pages) {
    const hasQuestion = page.root.querySelectorAll("h2,h3").some((heading) => question.test(heading.text.trim()) && heading.text.trim().length > 8);
    if (hasQuestion) questionHeadingPages++;
    const paragraphs = page.root.querySelectorAll("p").map((paragraph) => paragraph.text.trim()).filter((text) => text.split(/\s+/).length >= 35 && text.length <= 1200);
    if (hasQuestion && paragraphs.length > 0) answerablePages++;
    for (const text of paragraphs.slice(0, 2)) citationCandidates.push({ url: page.url, text: text.slice(0, 400), words: text.split(/\s+/).length });
  }
  const entitySchemaPresent = ctx.pages.some((page) => page.root.querySelectorAll('script[type="application/ld+json"]').some((script) => /"@type"\s*:\s*(?:"Organization"|\[.*Organization)/i.test(script.textContent)));
  const llmsTxt = { present: Boolean(ctx.llmsTxt), status: ctx.llmsTxt?.status ?? null };
  const score = Math.min(100, (llmsTxt.present ? 25 : 0) + (ctx.pages.length > 0 ? Math.round((questionHeadingPages / ctx.pages.length) * 25) : 0) + (ctx.pages.length > 0 ? Math.round((answerablePages / ctx.pages.length) * 25) : 0) + (entitySchemaPresent ? 25 : 0));
  const recommendations = [
    ...(!llmsTxt.present ? ["Kök dizine güncel ve seçici bir llms.txt ekleyin."] : []),
    ...(questionHeadingPages === 0 ? ["Hedef sorguları soru biçimli H2/H3 başlıklara ve doğrudan cevap pasajlarına dönüştürün."] : []),
    ...(answerablePages < questionHeadingPages ? ["Soru başlıklarının hemen altında 35+ kelimelik özgün ve kaynaklanabilir cevaplar yazın."] : []),
    ...(!entitySchemaPresent ? ["Organization veya LocalBusiness JSON-LD ile markanın entity bağlamını netleştirin."] : []),
  ];
  return { score, llmsTxt, questionHeadingPages, answerablePages, entitySchemaPresent, citationCandidates: citationCandidates.slice(0, 20), recommendations };
}
