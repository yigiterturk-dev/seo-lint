import type { HTMLElement } from "node-html-parser";
import type { Finding, Category } from "./finding.js";

export type Framework = "next" | "vite" | "react" | "unknown";

/** Statik kurallara verilen bağlam: projenin kaynak kodu. */
export interface StaticContext {
  projectName: string;
  /** Projenin mutlak kök yolu (tilde çözülmüş). */
  root: string;
  framework: Framework;
  /** package.json içeriği (varsa). */
  pkg: Record<string, unknown> | null;
  /**
   * Glob yardımcı: kök göreli desenle eşleşen dosya yollarını döndürür.
   * Sync çalışır — kurallar basit kalsın diye.
   */
  glob(patterns: string | string[]): string[];
  /** Dosyayı UTF-8 metin olarak okur; yoksa null. */
  read(relPath: string): string | null;
}

/** Canlı kurallara verilen bağlam: çekilmiş HTML + yardımcı fetch. */
export interface LiveContext {
  projectName: string;
  url: string;
  status: number;
  finalUrl: string;
  /** Ham HTML gövdesi. */
  html: string;
  /** Ayrıştırılmış kök DOM düğümü. */
  root: HTMLElement;
  /** Yanıt header'ları (küçük harfli anahtarlar). */
  headers: Record<string, string>;
  /** Aynı origin altında yardımcı GET — robots.txt / sitemap.xml için. */
  fetchText(pathOrUrl: string): Promise<{ status: number; body: string } | null>;
  /** Bağlantı örneklemesi için HEAD/GET; sadece status döner. */
  probe(url: string): Promise<number | null>;
}

export interface StaticRule {
  kind: "static";
  id: string;
  title: string;
  category: Category;
  run(ctx: StaticContext): Finding[];
}

export interface LiveRule {
  kind: "live";
  id: string;
  title: string;
  category: Category;
  run(ctx: LiveContext): Promise<Finding[]> | Finding[];
}

export type Rule = StaticRule | LiveRule;
