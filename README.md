# seo-lint

A technical SEO linter for any website. Point it at a URL: it crawls the site, runs ~40 checks, and prints each problem with the evidence it found and how to fix it. Add `--fail-under` and it becomes a CI gate.

```sh
npx github:yigiterturk-dev/seo-lint https://your-site.com
```

```
https://example.com/  score 84/100 (B)  ·  1 pages crawled
  Meta            66
  Structure       59
  ...

HIGH     No meta description
         <meta name="description"> is missing or empty.
         fix: Add a unique, click-worthy meta description of 50-160 characters.
MEDIUM   robots.txt missing (404/unreachable)
         HTTP 404
         fix: Publish a /robots.txt that at least references your sitemap.
...
```

No account, no API key, no headless browser required.

## What it checks

- **Meta & social:** title and description length, duplicates across pages, Open Graph, Twitter Card
- **Structure:** H1 presence and count, heading order, thin content
- **Indexability:** robots.txt, sitemap.xml (and dead sitemap entries), canonical tags and conflicts, noindex, viewport
- **Links:** broken internal and external links, redirect chains, orphan pages, links without an accessible name
- **International:** hreflang codes and reciprocity
- **Structured data:** JSON-LD presence, parse errors, missing `@type`, Organization schema
- **Images:** missing alt, missing dimensions, legacy formats, missing lazy-loading
- **Performance signals:** HTML size, render-blocking CSS/JS, response time; optional PageSpeed Insights (Core Web Vitals)
- **Server:** HTTPS redirect, mixed content, security headers, compression, cache headers
- **AI search (GEO):** llms.txt, question-style headings
- **Accessibility basics:** form labels, link and button names, duplicate ids, `lang` attribute

## Options

```
--pages <n>         max pages to crawl (default 25)
--lang <en|tr>      language of findings (default en)
--json              print the full report as JSON to stdout
--html <file>       write a standalone HTML report
--md <file>         write a Markdown report
--fail-under <n>    exit 1 if overall score < n
--fail-on <sev>     exit 1 if any finding is at or above: critical|high|medium|low
--no-external       skip PageSpeed Insights and backlink lookups
--psi-key <key>     PageSpeed Insights API key (or env PSI_API_KEY)
```

Exit codes: `0` passed, `1` failed a `--fail-*` threshold, `2` usage error or the site could not be fetched.

## In CI

Run it against a preview deployment and block the merge if SEO regresses:

```yaml
- run: npx github:yigiterturk-dev/seo-lint ${{ steps.deploy.outputs.url }} --fail-on high --no-external
```

## Safety

The crawler only requests public addresses. Private, loopback and cloud-metadata IPs are refused, also after redirects, so it is safe to run behind a web form. Set `SEO_LINT_ALLOW_PRIVATE_TARGETS=1` to audit `localhost` during development.

## License

MIT
