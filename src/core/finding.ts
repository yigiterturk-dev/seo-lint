import type { Severity } from "./severity.js";

/** SEO bulgularının gruplandığı kategoriler. */
export type Category =
  | "Crawlability"
  | "Indexability"
  | "On-Page"
  | "Structured Data"
  | "Social"
  | "Internationalization"
  | "Performance"
  | "Images"
  | "AI/GEO"
  // (Additive) Yeni modüller — mevcut kategoriler korunuyor, sadece eklendi.
  | "Erişilebilirlik"
  | "Performans";

export const CATEGORIES: Category[] = [
  "Crawlability",
  "Indexability",
  "On-Page",
  "Structured Data",
  "Social",
  "Internationalization",
  "Performance",
  "Images",
  "AI/GEO",
  "Erişilebilirlik",
  "Performans",
];

export interface Finding {
  /** Kuralın kararlı kimliği, ör. "onpage/title-missing" */
  id: string;
  title: string;
  category: Category;
  severity: Severity;
  /** Kanıt: dosya:satır ya da HTTP/HTML alıntısı */
  evidence: string;
  /** Nasıl düzeltilir */
  remediation: string;
  /**
   * (Opsiyonel, additive) Kopyalanabilir kod/markup düzeltme parçacığı.
   * Şema geriye dönük uyumluluğu: yalnızca eklendi, mevcut alanlar korunuyor.
   */
  snippet?: string;
  /**
   * (Opsiyonel, additive) Yerelleştirme için dinamik değerler. Türkçe başlık
   * çalışma anında interpolasyonla üretilir; İngilizce sözlük (core/i18n.ts) bu
   * değerleri `{ad}` yer tutucularına yerleştirir. Yoksa TR üretimi değişmez.
   */
  params?: Record<string, string | number | boolean>;
}

export function finding(f: Finding): Finding {
  return f;
}
