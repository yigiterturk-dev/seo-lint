import type { CrawlData } from "../crawl/types.js";

export interface EntityReport {
  pagesWithJsonLd: number;
  types: Record<string, number>;
  organization: {
    present: boolean;
    pages: number;
    names: string[];
    urls: string[];
    sameAs: string[];
    complete: boolean;
  };
  recommendations: string[];
}

function nodes(value: unknown): Record<string, unknown>[] {
  if (!value || typeof value !== "object") return [];
  if (Array.isArray(value)) return value.flatMap(nodes);
  const record = value as Record<string, unknown>;
  const graph = Array.isArray(record["@graph"]) ? record["@graph"] : [];
  return [record, ...graph.flatMap(nodes)];
}

export function collectEntityReport(ctx: CrawlData): EntityReport {
  const types: Record<string, number> = {};
  const names = new Set<string>();
  const urls = new Set<string>();
  const sameAs = new Set<string>();
  const organizationPages = new Set<string>();
  let pagesWithJsonLd = 0;
  for (const page of ctx.pages) {
    const pageNodes: Record<string, unknown>[] = [];
    for (const script of page.root.querySelectorAll('script[type="application/ld+json"]')) {
      try { pageNodes.push(...nodes(JSON.parse(script.textContent))); } catch { /* live rule owns invalid JSON */ }
    }
    if (pageNodes.length) pagesWithJsonLd++;
    for (const node of pageNodes) {
      const rawType = node["@type"];
      const nodeTypes = Array.isArray(rawType) ? rawType : [rawType];
      for (const type of nodeTypes) {
        if (typeof type !== "string") continue;
        types[type] = (types[type] ?? 0) + 1;
        if (type === "Organization" || type === "Corporation" || type === "LocalBusiness") {
          organizationPages.add(page.url);
          if (typeof node.name === "string") names.add(node.name);
          if (typeof node.url === "string") urls.add(node.url);
          if (Array.isArray(node.sameAs)) for (const value of node.sameAs) if (typeof value === "string") sameAs.add(value);
        }
      }
    }
  }
  const present = organizationPages.size > 0;
  const complete = present && names.size > 0 && urls.size > 0 && sameAs.size > 0;
  const recommendations = [
    ...(!present ? ["Organization/LocalBusiness schema ekleyin."] : []),
    ...(present && names.size === 0 ? ["Organization schema içine tutarlı name alanı ekleyin."] : []),
    ...(present && urls.size === 0 ? ["Organization schema içine canonical url alanı ekleyin."] : []),
    ...(present && sameAs.size === 0 ? ["Resmî sosyal profil ve marka profillerini sameAs ile bağlayın."] : []),
  ];
  return { pagesWithJsonLd, types, organization: { present, pages: organizationPages.size, names: [...names], urls: [...urls], sameAs: [...sameAs], complete }, recommendations };
}
