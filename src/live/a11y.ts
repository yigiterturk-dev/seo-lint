import type { LiveRule } from "../core/rule.js";
import type { Finding } from "../core/finding.js";
import type { HTMLElement } from "node-html-parser";
import { L } from "../core/i18n.js";

/**
 * Erişilebilirlik (a11y / WCAG temelleri) — çekilmiş HTML üzerinde yüksek değerli,
 * düşük yanlış-pozitif kontroller.
 *
 * KOORDİNASYON (tekrar YOK):
 *  - <img alt> eksikliği → live/images + static/img-alt zaten SEO açısından yakalıyor;
 *    burada yalnızca DEKORATİF/anlamlı ayrımına dair *ek* sinyal verilir, ham "alt yok"
 *    tekrar edilmez.
 *  - <html lang> → live/indexability/no-lang zaten yakalıyor (tekrar yok).
 *  - <title> eksikliği → live/title-meta/no-title zaten yakalıyor (tekrar yok).
 *  - Başlık atlaması (h1→h3) → live/headings/hierarchy-skip zaten yakalıyor (tekrar yok).
 *
 * Bu kural, yukarıdakiler DIŞINDA kalan yüksek-değerli WCAG maddelerini kapsar:
 *  - Form input'larında erişilebilir ad (label / aria-label) yok  → yüksek (kesin)
 *  - Buton / link erişilebilir ad yok (ikon-only, boş)            → yüksek (kesin)
 *  - Geçersiz ARIA role değeri                                    → orta (olası)
 *  - Yinelenen id (label/aria bağını bozar)                       → orta
 *  - Pozitif tabindex (odak sırasını bozan anti-pattern)          → orta (olası)
 */

/** WAI-ARIA 1.2 geçerli role değerleri (yaygın alt küme). */
const VALID_ROLES = new Set([
  "alert", "alertdialog", "application", "article", "banner", "button",
  "cell", "checkbox", "columnheader", "combobox", "complementary",
  "contentinfo", "definition", "dialog", "directory", "document", "feed",
  "figure", "form", "grid", "gridcell", "group", "heading", "img", "link",
  "list", "listbox", "listitem", "log", "main", "marquee", "math", "menu",
  "menubar", "menuitem", "menuitemcheckbox", "menuitemradio", "navigation",
  "none", "note", "option", "presentation", "progressbar", "radio",
  "radiogroup", "region", "row", "rowgroup", "rowheader", "scrollbar",
  "search", "searchbox", "separator", "slider", "spinbutton", "status",
  "switch", "tab", "table", "tablist", "tabpanel", "term", "textbox",
  "timer", "toolbar", "tooltip", "tree", "treegrid", "treeitem",
]);

/** Erişilebilir ad kaynaklarından biri var mı? */
function hasAriaName(el: HTMLElement): boolean {
  const label = el.getAttribute("aria-label");
  if (label && label.trim()) return true;
  const labelledby = el.getAttribute("aria-labelledby");
  if (labelledby && labelledby.trim()) return true;
  const title = el.getAttribute("title");
  if (title && title.trim()) return true;
  return false;
}

/** Bir düğümün içinde erişilebilir ad taşıyan gömülü içerik var mı (img alt / svg title)? */
function hasEmbeddedName(el: HTMLElement): boolean {
  for (const img of el.querySelectorAll("img")) {
    const alt = img.getAttribute("alt");
    if (alt && alt.trim()) return true;
  }
  for (const svg of el.querySelectorAll("svg")) {
    if (svg.getAttribute("aria-label")?.trim()) return true;
    if (svg.querySelector("title")?.text?.trim()) return true;
  }
  return false;
}

function snip(el: HTMLElement): string {
  return el.toString().replace(/\s+/g, " ").slice(0, 90);
}

export const a11yRule: LiveRule = {
  kind: "live",
  id: "live/a11y",
  title: "Erişilebilirlik (WCAG: label/ad/aria)",
  category: "Erişilebilirlik",
  run(ctx): Finding[] {
    const findings: Finding[] = [];

    // ── 1. Form input'ları için erişilebilir ad (label / aria) ──────────────
    // type=hidden/submit/reset/button dışı; bunlar ayrı ele alınır.
    const NO_LABEL_TYPES = new Set(["hidden", "submit", "reset", "button", "image"]);
    const controls = ctx.root.querySelectorAll("input, select, textarea");
    const unlabeled: string[] = [];
    for (const c of controls) {
      const type = (c.getAttribute("type") || "").toLowerCase();
      if (c.tagName.toLowerCase() === "input" && NO_LABEL_TYPES.has(type)) continue;
      // Erişilebilir ad var mı?
      if (hasAriaName(c)) continue;
      if (c.closest("label")) continue; // sarmalayan <label>
      if (c.hasAttribute("hidden") || c.closest('[aria-hidden="true"]')) continue; // erişilebilirlik ağacında yok (honeypot)
      const id = c.getAttribute("id");
      if (id && ctx.root.querySelector(`label[for="${id}"]`)) continue; // açık <label for>
      unlabeled.push(snip(c));
    }
    if (unlabeled.length > 0) {
      findings.push({
        id: "live/a11y/input-no-label",
        title: L(`${unlabeled.length} form alanında ilişkili <label>/aria-label yok`, `${unlabeled.length} form fields have no associated <label>/aria-label`),
        category: "Erişilebilirlik",
        severity: "high",
        evidence: unlabeled.slice(0, 6).join("\n"),
        remediation:
          L("Her form alanına programatik ad verin. Placeholder yeterli DEĞİLDİR (WCAG 3.3.2 / 4.1.2).", "Give every form field a programmatic name. A placeholder is NOT enough (WCAG 3.3.2 / 4.1.2)."),
        snippet:
          '<label for="email">E-posta</label>\n<input id="email" type="email">\n<!-- ya da -->\n<input type="email" aria-label="E-posta">',
      });
    }

    // ── 2. Buton erişilebilir adı (ikon-only / boş) ─────────────────────────
    const buttons = ctx.root.querySelectorAll('button, [role="button"], input[type="button"], input[type="submit"]');
    const namelessBtn: string[] = [];
    for (const b of buttons) {
      const tag = b.tagName.toLowerCase();
      if (tag === "input") {
        const val = b.getAttribute("value");
        if ((val && val.trim()) || hasAriaName(b)) continue;
        namelessBtn.push(snip(b));
        continue;
      }
      if (b.text.trim()) continue;
      if (hasAriaName(b)) continue;
      if (hasEmbeddedName(b)) continue;
      namelessBtn.push(snip(b));
    }
    if (namelessBtn.length > 0) {
      findings.push({
        id: "live/a11y/button-no-name",
        title: L(`${namelessBtn.length} butonun erişilebilir adı yok (ikon-only/boş)`, `${namelessBtn.length} buttons have no accessible name (icon-only/empty)`),
        category: "Erişilebilirlik",
        severity: "high",
        evidence: namelessBtn.slice(0, 6).join("\n"),
        remediation:
          L("İkon-only butonlara aria-label ekleyin; ekran okuyucular aksi halde 'button' dışında hiçbir şey okumaz (WCAG 4.1.2).", "Add aria-label to icon-only buttons; otherwise screen readers announce nothing but 'button' (WCAG 4.1.2)."),
        snippet: '<button aria-label="Menüyü aç"><svg aria-hidden="true">…</svg></button>',
      });
    }

    // ── 3. Link erişilebilir adı (boş <a href>) ─────────────────────────────
    const links = ctx.root.querySelectorAll("a[href]");
    const namelessLink: string[] = [];
    for (const a of links) {
      if (a.text.trim()) continue;
      if (hasAriaName(a)) continue;
      if (hasEmbeddedName(a)) continue;
      namelessLink.push(snip(a));
    }
    if (namelessLink.length > 0) {
      findings.push({
        id: "live/a11y/link-no-name",
        title: L(`${namelessLink.length} bağlantının erişilebilir adı yok (boş/ikon-only)`, `${namelessLink.length} links have no accessible name (empty/icon-only)`),
        category: "Erişilebilirlik",
        severity: "high",
        evidence: namelessLink.slice(0, 6).join("\n"),
        remediation:
          L("Boş/ikon-only linklere metin ya da aria-label verin; içindeki <img>'ye anlamlı alt ekleyin (WCAG 2.4.4).", "Give empty/icon-only links text or an aria-label; add meaningful alt text to any <img> inside (WCAG 2.4.4)."),
        snippet: '<a href="/" aria-label="Ana sayfa"><svg aria-hidden="true">…</svg></a>',
      });
    }

    // ── 4. Geçersiz ARIA role değeri ────────────────────────────────────────
    const roled = ctx.root.querySelectorAll("[role]");
    const badRoles: string[] = [];
    for (const el of roled) {
      const roleAttr = (el.getAttribute("role") || "").trim().toLowerCase();
      if (!roleAttr) continue;
      // role birden çok token içerebilir; hiçbiri geçerli değilse bulgu.
      const tokens = roleAttr.split(/\s+/);
      if (!tokens.some((t) => VALID_ROLES.has(t))) {
        badRoles.push(`role="${roleAttr}" → ${snip(el).slice(0, 60)}`);
      }
    }
    if (badRoles.length > 0) {
      findings.push({
        id: "live/a11y/invalid-role",
        title: L(`${badRoles.length} geçersiz ARIA role değeri`, `${badRoles.length} invalid ARIA role values`),
        category: "Erişilebilirlik",
        severity: "medium",
        evidence: badRoles.slice(0, 6).join("\n"),
        remediation:
          L("Geçersiz role değeri tarayıcı tarafından yok sayılır. WAI-ARIA 1.2 sözlüğündeki geçerli bir role kullanın ya da kaldırın.", "Browsers ignore invalid role values. Use a valid role from the WAI-ARIA 1.2 vocabulary or remove it."),
      });
    }

    // ── 5. Yinelenen id (label/aria bağını ve odaklamayı bozar) ─────────────
    const ids = new Map<string, number>();
    for (const el of ctx.root.querySelectorAll("[id]")) {
      const id = el.getAttribute("id")?.trim();
      if (id) ids.set(id, (ids.get(id) || 0) + 1);
    }
    const dupIds = [...ids.entries()].filter(([, n]) => n > 1).map(([id, n]) => `id="${id}" (${n} kez)`);
    if (dupIds.length > 0) {
      findings.push({
        id: "live/a11y/duplicate-id",
        title: L(`${dupIds.length} yinelenen id (aria/label bağını bozar)`, `${dupIds.length} duplicate ids (breaks aria/label associations)`),
        category: "Erişilebilirlik",
        severity: "medium",
        evidence: dupIds.slice(0, 6).join("\n"),
        remediation:
          L("id değerleri sayfa içinde benzersiz olmalı; label[for], aria-labelledby ve odak yönetimi buna dayanır (WCAG 4.1.1).", "id values must be unique within the page; label[for], aria-labelledby and focus management depend on it (WCAG 4.1.1)."),
      });
    }

    // ── 6. Pozitif tabindex (odak sırası anti-pattern) ──────────────────────
    let posTab = 0;
    for (const el of ctx.root.querySelectorAll("[tabindex]")) {
      const t = Number(el.getAttribute("tabindex"));
      if (Number.isFinite(t) && t > 0) posTab++;
    }
    if (posTab > 0) {
      findings.push({
        id: "live/a11y/positive-tabindex",
        title: L(`${posTab} elemanda pozitif tabindex (odak sırasını bozar)`, `${posTab} elements with positive tabindex (breaks focus order)`),
        category: "Erişilebilirlik",
        severity: "medium",
        evidence: L(`tabindex > 0 kullanan ${posTab} eleman; DOM sırasından kopuk, kırılgan odak akışı.`, `${posTab} elements use tabindex > 0; focus order detached from DOM order and fragile.`),
        remediation:
          L("tabindex için yalnızca 0 (doğal sıraya kat) ya da -1 (programatik odak) kullanın; pozitif değerlerden kaçının.", "Use only 0 (join natural order) or -1 (programmatic focus) for tabindex; avoid positive values."),
      });
    }

    return findings;
  },
};
