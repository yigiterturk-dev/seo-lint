import type { DeepReport } from "./runner.js";
import type { BucketScore } from "./buckets.js";
import { measurementLabel } from "./buckets.js";
import type { Severity } from "../core/severity.js";

/* ============================================================================
   SEO audit — WHITE-LABEL, tek-dosya, TR+EN müşteri raporu.
   Kategori halkaları + sorun kartları (maliyet/çözüm satış dili) + tahmin dipnotu.
   ========================================================================== */

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * White-label marka katmanı. Ajanslar raporu kendi adlarına teslim eder:
 * `name` üst bar/başlıkta, `accent` vurgu renginde, `footer` alt notta görünür.
 * `hidePoweredBy` "powered by" satırını kaldırır. Tüm alanlar sanitize edilir.
 */
export interface Brand {
  name?: string;
  accent?: string;
  footer?: string;
  hidePoweredBy?: boolean;
}

const BRAND_MAX = { name: 80, footer: 300 };

function sanitizeBrand(brand?: Brand): Required<Pick<Brand, "name" | "accent" | "footer" | "hidePoweredBy">> {
  const accent = typeof brand?.accent === "string" && /^#[0-9a-f]{6}$/i.test(brand.accent.trim()) ? brand.accent.trim() : "#6c7bff";
  return {
    name: (brand?.name ?? "seo-lint").replace(/[<>]/g, "").trim().slice(0, BRAND_MAX.name) || "seo-lint",
    accent,
    footer: (brand?.footer ?? "").replace(/[<>]/g, "").trim().slice(0, BRAND_MAX.footer),
    hidePoweredBy: brand?.hidePoweredBy === true,
  };
}

/** İki-dilli metin: TR görünür, EN data-attr'de; JS toggle değiştirir. */
function tx(tr: string, en: string): string {
  return `<span data-tr="${esc(tr)}" data-en="${esc(en)}">${esc(tr)}</span>`;
}

const SEV_TR: Record<Severity, string> = {
  critical: "KRİTİK",
  high: "YÜKSEK",
  medium: "ORTA",
  low: "DÜŞÜK",
  info: "BİLGİ",
};
const SEV_EN: Record<Severity, string> = {
  critical: "CRITICAL",
  high: "HIGH",
  medium: "MEDIUM",
  low: "LOW",
  info: "INFO",
};
const SEV_ORDER: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };

/** Sorunun "maliyeti" — satış dili (severity'ye göre). */
const COST_TR: Record<Severity, string> = {
  critical: "İş etkisi: düzeltilmezse organik trafik ve müşteri doğrudan kaybediliyor.",
  high: "İş etkisi: belirgin sıralama ve dönüşüm kaybı riski — öncelikli düzeltilmeli.",
  medium: "İş etkisi: sıralama ve kullanıcı deneyimini ölçülebilir düzeyde aşağı çekiyor.",
  low: "İş etkisi: küçük ama birikimli bir iyileştirme fırsatı.",
  info: "Bilgi / doğrulama — skoru etkilemez.",
};
const COST_EN: Record<Severity, string> = {
  critical: "Business impact: left unfixed, this directly loses organic traffic and customers.",
  high: "Business impact: notable ranking and conversion loss risk — fix first.",
  medium: "Business impact: measurably lowers rankings and user experience.",
  low: "Business impact: small but cumulative improvement opportunity.",
  info: "Informational / verification — does not affect the score.",
};

function scoreColor(score: number): string {
  if (score >= 80) return "#2ecc71";
  if (score >= 60) return "#f1c40f";
  if (score >= 40) return "#e67e22";
  return "#e74c3c";
}

function sevColor(sev: Severity): string {
  return { critical: "#e74c3c", high: "#e67e22", medium: "#f1c40f", low: "#3498db", info: "#7f8c8d" }[sev];
}

/** SVG halka (donut) — skor + etiket. */
function ring(score: number, size: number, stroke: number): string {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const off = c * (1 - score / 100);
  const col = scoreColor(score);
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" class="ring">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#e9edf2" stroke-width="${stroke}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${col}" stroke-width="${stroke}"
      stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" stroke-linecap="round"
      transform="rotate(-90 ${size / 2} ${size / 2})"/>
    <text x="50%" y="50%" text-anchor="middle" dy=".35em" font-size="${size * 0.28}" font-weight="800" fill="${col}">${score}</text>
  </svg>`;
}

function categoryCard(b: BucketScore): string {
  const total = b.counts.critical + b.counts.warning + b.counts.info;
  return `<a class="cat-card" href="#cat-${esc(b.key)}">
    ${ring(b.score, 96, 10)}
    <div class="cat-name">${tx(b.key, b.labelEn)}</div>
    <div class="cat-issues">
      ${b.counts.critical ? `<span class="chip crit">${b.counts.critical}</span>` : ""}
      ${b.counts.warning ? `<span class="chip warn">${b.counts.warning}</span>` : ""}
      <span class="chip muted">${total} ${tx("sorun", "issues")}</span>
    </div>
  </a>`;
}

function findingCard(f: DeepReport["findings"][number]): string {
  const m = measurementLabel(f.id);
  const mtag =
    m === "measured"
      ? `<span class="mtag measured">${tx("gerçek ölçüm", "measured")}</span>`
      : m === "estimated"
      ? `<span class="mtag estimated">${tx("HTML tahmini", "HTML estimate")}</span>`
      : "";
  const evidence = f.evidence ? `<pre class="evi">${esc(f.evidence)}</pre>` : "";
  const snippet = f.snippet ? `<pre class="snip">${esc(f.snippet)}</pre>` : "";
  return `<div class="fcard sev-${f.severity}">
    <div class="fhead">
      <span class="sev-badge" style="background:${sevColor(f.severity)}">${tx(SEV_TR[f.severity], SEV_EN[f.severity])}</span>
      ${mtag}
      <span class="ftitle">${esc(f.title)}</span>
    </div>
    ${evidence}
    <div class="cost">${tx(COST_TR[f.severity], COST_EN[f.severity])}</div>
    ${f.remediation ? `<div class="fix"><b>${tx("Çözüm", "Fix")}:</b> ${esc(f.remediation)}</div>` : ""}
    ${snippet}
  </div>`;
}

function psiPanel(report: DeepReport): string {
  if (!report.psi) return "";
  const rows = [report.psi.mobile, report.psi.desktop]
    .map((r) => {
      const label = r.strategy === "mobile" ? tx("Mobil", "Mobile") : tx("Masaüstü", "Desktop");
      if (!r.available) return `<div class="psi-row"><b>${label}</b> — ${tx("veri yok", "no data")} (${esc(r.reason || "")})</div>`;
      const field = r.field
        ? ` · ${tx("Saha", "Field")}: LCP ${r.field.lcp.value ?? "?"}${r.field.lcp.unit} / INP ${r.field.inp.value ?? "?"}${r.field.inp.unit} / CLS ${r.field.cls.value ?? "?"}`
        : ` · ${tx("saha verisi yok", "no field data")}`;
      return `<div class="psi-row"><b>${label}</b> — ${tx("Performans", "Performance")} <b style="color:${scoreColor(r.performanceScore ?? 0)}">${r.performanceScore ?? "?"}/100</b> · LCP ${r.lab?.lcp != null ? Math.round(r.lab.lcp) + "ms" : "?"} · CLS ${r.lab?.cls != null ? r.lab.cls.toFixed(3) : "?"}${field}</div>`;
    })
    .join("");
  return `<section class="panel"><h2>${tx("Hız / Core Web Vitals — PSI gerçek ölçüm", "Speed / Core Web Vitals — PSI measured")}</h2>${rows}</section>`;
}

export function buildDeepHtml(report: DeepReport, options: { brand?: Brand } = {}): string {
  const host = new URL(report.target.url).hostname;
  const s = report.score;
  const brand = sanitizeBrand(options.brand);
  const dateStr = new Date(report.generatedAt).toLocaleString("tr-TR");

  const catCards = s.buckets.map(categoryCard).join("");
  const sections = s.buckets
    .filter((b) => b.findings.length > 0)
    .map((b) => {
      const cards = b.findings
        .slice()
        .sort((a, c) => SEV_ORDER[a.severity] - SEV_ORDER[c.severity])
        .map(findingCard)
        .join("");
      return `<section class="catsec" id="cat-${esc(b.key)}">
        <div class="catsec-head">
          <h2>${tx(b.key, b.labelEn)}</h2>
          <span class="catsec-score" style="color:${scoreColor(b.score)}">${b.score}/100</span>
        </div>
        ${cards}
      </section>`;
    })
    .join("");

  return `<!doctype html><html lang="tr"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(brand.name)} — SEO ${esc(host)}</title>
<style>
  :root{--bg:#0f1420;--card:#161d2e;--ink:#e8edf5;--mut:#93a1b5;--line:#232c40;--brand:${brand.accent};}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
  .wrap{max-width:1040px;margin:0 auto;padding:32px 20px 80px}
  a{color:inherit;text-decoration:none}
  .topbar{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
  .brand{font-weight:800;letter-spacing:.5px}.brand .dot{color:var(--brand)}
  .lang button{background:var(--card);color:var(--mut);border:1px solid var(--line);padding:5px 12px;border-radius:8px;cursor:pointer;font-weight:600}
  .lang button.active{color:#fff;border-color:var(--brand);background:var(--brand)}
  .hero{display:flex;gap:28px;align-items:center;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:26px;margin:18px 0 26px;flex-wrap:wrap}
  .hero .meta h1{margin:0 0 4px;font-size:22px}
  .hero .meta .sub{color:var(--mut);font-size:14px}
  .hero .big{display:flex;align-items:center;gap:18px}
  .grade{font-size:34px;font-weight:800}
  .issue-row{display:flex;gap:10px;margin-top:10px;flex-wrap:wrap}
  .pill{border-radius:999px;padding:5px 12px;font-weight:700;font-size:13px;border:1px solid var(--line)}
  .pill.crit{background:rgba(231,76,60,.15);color:#ff6b5e}
  .pill.warn{background:rgba(241,196,15,.14);color:#f4d03f}
  .pill.info{background:rgba(127,140,157,.14);color:var(--mut)}
  h2{font-size:17px;margin:0}
  .cat-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px;margin-bottom:30px}
  .cat-card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;display:flex;flex-direction:column;align-items:center;gap:8px;transition:.15s}
  .cat-card:hover{border-color:var(--brand);transform:translateY(-2px)}
  .cat-name{font-weight:700;font-size:14px}
  .cat-issues{display:flex;gap:5px;flex-wrap:wrap;justify-content:center}
  .chip{font-size:11px;font-weight:700;padding:2px 7px;border-radius:6px}
  .chip.crit{background:rgba(231,76,60,.2);color:#ff6b5e}.chip.warn{background:rgba(241,196,15,.18);color:#f4d03f}.chip.muted{background:rgba(127,140,157,.15);color:var(--mut)}
  .panel{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px 20px;margin-bottom:26px}
  .panel h2{margin-bottom:10px}.psi-row{color:var(--mut);padding:3px 0;font-size:14px}
  .catsec{margin-bottom:30px}
  .catsec-head{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid var(--line);padding-bottom:8px;margin-bottom:14px}
  .catsec-score{font-weight:800;font-size:18px}
  .fcard{background:var(--card);border:1px solid var(--line);border-left:4px solid var(--line);border-radius:12px;padding:14px 16px;margin-bottom:12px}
  .fcard.sev-critical{border-left-color:#e74c3c}.fcard.sev-high{border-left-color:#e67e22}.fcard.sev-medium{border-left-color:#f1c40f}.fcard.sev-low{border-left-color:#3498db}.fcard.sev-info{border-left-color:#7f8c8d}
  .fhead{display:flex;gap:9px;align-items:center;flex-wrap:wrap;margin-bottom:8px}
  .sev-badge{color:#111;font-weight:800;font-size:11px;padding:3px 8px;border-radius:6px}
  .mtag{font-size:11px;font-weight:700;padding:3px 8px;border-radius:6px;border:1px solid var(--line)}
  .mtag.measured{color:#2ecc71;border-color:rgba(46,204,113,.4)}
  .mtag.estimated{color:#f1c40f;border-color:rgba(241,196,15,.4)}
  .ftitle{font-weight:700}
  pre.evi,pre.snip{background:#0c111c;border:1px solid var(--line);border-radius:8px;padding:10px 12px;overflow-x:auto;font-size:12.5px;color:#b9c4d6;white-space:pre-wrap;word-break:break-word;margin:8px 0}
  pre.snip{color:#8fd6a4}
  .cost{color:var(--mut);font-size:13.5px;margin:6px 0}
  .fix{font-size:14px;margin-top:4px}
  footer{margin-top:40px;padding-top:18px;border-top:1px solid var(--line);color:var(--mut);font-size:12.5px;line-height:1.7}
  [data-en]{}
</style></head>
<body><div class="wrap">
  <div class="topbar">
    <div class="brand">${esc(brand.name)} · ${tx("SEO Denetimi", "SEO Audit")}</div>
    <div class="lang"><button id="btr" class="active" onclick="setLang('tr')">TR</button><button id="ben" onclick="setLang('en')">EN</button></div>
  </div>

  <div class="hero">
    <div class="big">
      ${ring(s.overall, 130, 14)}
      <div><div class="grade" style="color:${scoreColor(s.overall)}">${s.grade}</div><div style="color:var(--mut);font-size:13px">${tx("Genel Skor", "Overall")}</div></div>
    </div>
    <div class="meta">
      <h1>${esc(host)}</h1>
      <div class="sub">${esc(report.target.finalUrl)} · ${report.crawl.pages} ${tx("sayfa tarandı", "pages crawled")} · ${esc(dateStr)}</div>
      <div class="issue-row">
        <span class="pill crit">${s.issues.critical} ${tx("kritik", "critical")}</span>
        <span class="pill warn">${s.issues.warning} ${tx("uyarı", "warnings")}</span>
        <span class="pill info">${s.issues.info} ${tx("bilgi", "info")}</span>
      </div>
    </div>
  </div>

  <div class="cat-grid">${catCards}</div>
  ${psiPanel(report)}
  ${sections}

  <footer>
    <div>${tx(
      "Performans bulguları iki kaynaktan gelir: “gerçek ölçüm” = PageSpeed Insights / Lighthouse; “HTML tahmini” = sayfa kaynağından sayım (kesin etki için canlı Lighthouse önerilir).",
      "Performance findings come from two sources: “measured” = PageSpeed Insights / Lighthouse; “HTML estimate” = counted from page source (live Lighthouse recommended for exact impact).",
    )}</div>
    <div>${tx(
      "Backlink verisi lite/tahminidir — referring domain, anchor ve DA/PA için paid API gerekir; uydurma değer üretilmedi.",
      "Backlink data is lite/estimated — referring domains, anchors and DA/PA require a paid API; no fabricated values were produced.",
    )}</div>
    <div>${esc(report.backlinks.note)}</div>
    ${brand.footer ? `<div style="margin-top:8px">${esc(brand.footer)}</div>` : ""}
    <div style="margin-top:8px;opacity:.7">${esc(brand.name)}${brand.hidePoweredBy ? "" : ` · seo-lint · ${esc(report.version)}`}</div>
  </footer>
</div>
<script>
  function setLang(l){
    document.getElementById('btr').classList.toggle('active', l==='tr');
    document.getElementById('ben').classList.toggle('active', l==='en');
    document.querySelectorAll('[data-tr]').forEach(function(el){
      el.textContent = l==='en' ? el.getAttribute('data-en') : el.getAttribute('data-tr');
    });
    document.documentElement.lang = l;
  }
  setLang(${JSON.stringify(report.lang)});
</script>
</body></html>`;
}
