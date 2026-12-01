import type { DeepReport } from "./runner.js";
import { measurementLabel } from "./buckets.js";
import type { Severity } from "../core/severity.js";

const SEV_LABEL: Record<Severity, string> = {
  critical: "KRİTİK",
  high: "YÜKSEK",
  medium: "ORTA",
  low: "DÜŞÜK",
  info: "BİLGİ",
};

const SEV_ORDER: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };

/** DERİN denetim → Markdown rapor (özet + kategori + tam bulgu listesi). */
export function buildDeepMarkdown(report: DeepReport): string {
  const L: string[] = [];
  const t = report.target;
  L.push(`# SEO audit — ${new URL(t.url).hostname}`);
  L.push("");
  L.push(`> ${t.finalUrl} · ${report.crawl.pages} sayfa tarandı · ${new Date(report.generatedAt).toLocaleString("tr-TR")}`);
  L.push("");
  L.push(`## Genel Skor: ${report.score.overall}/100 (${report.score.grade})`);
  L.push("");
  L.push(
    `Sorunlar: ${report.score.issues.critical} kritik · ${report.score.issues.warning} uyarı · ${report.score.issues.info} bilgi (toplam ${report.score.issues.total})`,
  );
  L.push("");
  L.push("### Kategori Skorları");
  L.push("");
  L.push("| Kategori | Skor | Not | Kritik | Uyarı | Bilgi |");
  L.push("|---|---|---|---|---|---|");
  for (const b of report.score.buckets) {
    L.push(
      `| ${b.key} (${b.labelEn}) | ${b.score}/100 | ${b.grade} | ${b.counts.critical} | ${b.counts.warning} | ${b.counts.info} |`,
    );
  }
  L.push("");

  // PSI
  if (report.psi) {
    L.push("### Performans (PSI — gerçek ölçüm)");
    for (const r of [report.psi.mobile, report.psi.desktop]) {
      if (r.available) {
        L.push(
          `- **${r.strategy === "mobile" ? "Mobil" : "Masaüstü"}**: Perf ${r.performanceScore}/100` +
            (r.lab?.lcp != null ? ` · LCP ${Math.round(r.lab.lcp)}ms` : "") +
            (r.lab?.cls != null ? ` · CLS ${r.lab.cls.toFixed(3)}` : ""),
        );
      } else {
        L.push(`- **${r.strategy === "mobile" ? "Mobil" : "Masaüstü"}**: alınamadı (${r.reason})`);
      }
    }
    L.push("");
  }

  // Backlink
  L.push("### Backlink (lite)");
  L.push(`- ${report.backlinks.note}`);
  L.push("");

  // Bulgular kategori kategori
  L.push("## Bulgular");
  L.push("");
  L.push("_Performans işareti: (ölçüm) = PSI/Lighthouse gerçek · (tahmin) = HTML sinyalinden._");
  L.push("");
  for (const b of report.score.buckets) {
    if (b.findings.length === 0) continue;
    L.push(`### ${b.key} — ${b.score}/100`);
    const sorted = b.findings.slice().sort((a, c) => SEV_ORDER[a.severity] - SEV_ORDER[c.severity]);
    for (const f of sorted) {
      const m = measurementLabel(f.id);
      const tag = m === "measured" ? " _(ölçüm)_" : m === "estimated" ? " _(tahmin)_" : "";
      L.push(`- **[${SEV_LABEL[f.severity]}]** ${f.title}${tag}`);
      if (f.evidence) L.push(`  - Kanıt: ${f.evidence.split("\n").join(" · ").slice(0, 300)}`);
      if (f.remediation) L.push(`  - Çözüm: ${f.remediation}`);
    }
    L.push("");
  }
  L.push("---");
  L.push(
    `_Performans metrikleri ${report.psi?.mobile.available ? "PSI (gerçek ölçüm) + " : ""}HTML sinyallerine dayanır; kesin CWV için canlı Lighthouse önerilir. Backlink verisi lite/tahmini — profil için paid API gerekir._`,
  );
  return L.join("\n");
}
