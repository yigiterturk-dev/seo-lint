import type { Finding } from "../core/finding.js";
import { L } from "../core/i18n.js";

/**
 * BACKLINK — lite / best-effort (ÜCRETSİZ kaynak, uydurma YOK).
 *
 * Doğru referring-domain + DA/PA verisi PAID API (Ahrefs/Semrush/Moz paid) gerektirir.
 * Bunu net "tahmini/lite" etiketiyle raporlarız ve paid gerektiğini açıkça belirtiriz.
 *
 * Ücretsiz gerçek sinyal: Common Crawl açık web grafiği. Common Crawl'ın en güncel
 * indeksinde bu host için YAKALANMIŞ URL sayısını (crawl görünürlüğü proxy'si) sayarız.
 * Bu bir backlink sayısı DEĞİLDİR — açıkça "görünürlük/indekslenmişlik" olarak etiketlenir.
 * Her çağrı kısa timeout + graceful: ağ/kaynak yoksa skoru bozmayan INFO döner.
 */

const COLLINFO = "https://index.commoncrawl.org/collinfo.json";

async function getJson(url: string, timeoutMs: number): Promise<any | null> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ac.signal, headers: { "user-agent": "seo-lint/0.1" } });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

async function getText(url: string, timeoutMs: number): Promise<string | null> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ac.signal, headers: { "user-agent": "seo-lint/0.1" } });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

export interface BacklinkResult {
  mode: "lite";
  source: "common-crawl" | "unavailable";
  /** Common Crawl'da yakalanan URL sayısı (backlink değil, görünürlük proxy'si). */
  capturedUrls: number | null;
  index?: string;
  note: string;
}

/** Host için Common Crawl görünürlüğünü sorgular (best-effort, graceful). */
export async function analyzeBacklinks(origin: string, timeoutMs = 12000): Promise<BacklinkResult> {
  let host: string;
  try {
    host = new URL(origin).hostname.replace(/^www\./, "");
  } catch {
    return {
      mode: "lite",
      source: "unavailable",
      capturedUrls: null,
      note: L("Geçersiz origin — backlink analizi atlandı.", "Invalid origin; backlink analysis skipped."),
    };
  }

  const collections = await getJson(COLLINFO, Math.min(timeoutMs, 8000));
  const latest = Array.isArray(collections) && collections.length ? collections[0] : null;
  const cdxApi: string | undefined = latest?.["cdx-api"];
  if (!cdxApi) {
    return {
      mode: "lite",
      source: "unavailable",
      capturedUrls: null,
      note: L("Common Crawl indeks listesi alınamadı (ağ/kota). Backlink profili için paid API (Ahrefs/Semrush/Moz) önerilir.", "Could not fetch the Common Crawl index list (network/quota). A paid API (Ahrefs/Semrush/Moz) is recommended for a backlink profile."),
    };
  }

  const q = `${cdxApi}?url=${encodeURIComponent("*." + host)}&output=json&limit=1000&fl=url`;
  const body = await getText(q, timeoutMs);
  if (body == null) {
    return {
      mode: "lite",
      source: "unavailable",
      capturedUrls: null,
      index: latest?.id,
      note: L("Common Crawl sorgusu yanıt vermedi (host indekste olmayabilir veya kota). Paid API ile gerçek backlink profili çıkarılabilir.", "The Common Crawl query did not respond (host may not be indexed, or quota). A paid API can produce a real backlink profile."),
    };
  }
  const lines = body.split("\n").filter((l) => l.trim().length > 0);
  return {
    mode: "lite",
    source: "common-crawl",
    capturedUrls: lines.length,
    index: latest?.id,
    note:
      L("Bu sayı Common Crawl'da YAKALANMIŞ URL adedidir (görünürlük proxy'si) — referring-domain/backlink SAYISI DEĞİLDİR. Gerçek backlink profili (referring domains, anchor, DA/PA, toksik link) için paid API gerekir.", "This is the number of URLs CAPTURED in Common Crawl (a visibility proxy), NOT a referring-domain/backlink count. A real backlink profile (referring domains, anchors, DA/PA, toxic links) needs a paid API."),
  };
}

/** Backlink sonucunu bir bilgilendirme bulgusuna çevirir (INFO — skoru etkilemez). */
export function backlinkFindings(r: BacklinkResult): Finding[] {
  if (r.source === "common-crawl") {
    return [
      {
        id: "deep/backlinks/lite",
        title: L(`Backlink (lite): Common Crawl'da ${r.capturedUrls}${r.capturedUrls === 1000 ? "+" : ""} yakalanmış URL`, `Backlink (lite): ${r.capturedUrls}${r.capturedUrls === 1000 ? "+" : ""} URLs captured in Common Crawl`),
        category: "Crawlability",
        severity: "info",
        evidence: L(`Common Crawl indeksi ${r.index ?? "?"} · host için ~${r.capturedUrls} yakalanmış URL.\n${r.note}`, `Common Crawl index ${r.index ?? "?"} · ~${r.capturedUrls} URLs captured for this host.\n${r.note}`),
        remediation:
          L("Otorite (referring domains + DA) doğrudan sıralama sinyalidir. Gerçek profil için paid API bağlayın; kısa vadede dijital PR + nitelikli dizin/ortaklık linkleriyle referring domain artırın.", "Authority (referring domains + DA) is a direct ranking signal. Connect a paid API for the real profile; short term, grow referring domains through digital PR and quality directory/partner links."),
      },
    ];
  }
  return [
    {
      id: "deep/backlinks/unavailable",
      title: L("Backlink profili: ücretsiz kaynakla ölçülemedi (paid veri gerekir)", "Backlink profile: not measurable from free sources (needs paid data)"),
      category: "Crawlability",
      severity: "info",
      evidence: r.note,
      remediation:
        L("Referring domains, anchor dağılımı, DA/PA ve toksik link için Ahrefs/Semrush/Moz paid API bağlayın. Uydurma sayı üretilmedi.", "Connect an Ahrefs/Semrush/Moz paid API for referring domains, anchor distribution, DA/PA and toxic links. No numbers were invented."),
    },
  ];
}
