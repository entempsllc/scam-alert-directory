# Scam Alert Directory

A static, SEO-optimized directory of scams targeting seniors and everyday consumers. GitHub Actions builds the site into `dist/` and deploys it to GitHub Pages, and pulls new official FTC/FBI alerts daily. Zero hosting cost, zero paid services, zero dependencies (plain Node).

## Repo layout (flat on purpose)

| File | What it is |
|---|---|
| `scam-data-*.json` | All scam content (6 category files, 24 scams) — edit these |
| `alert-*.json` | Auto-generated entries from official feeds (appear on /emerging/) |
| `build.mjs` | Static site generator → builds everything into `dist/` |
| `fetch-alerts.mjs` | Pulls FTC/FBI RSS feeds; creates alert entries + `pending-digest.md` |
| `style.css` | Site stylesheet |
| `config.json` | Site name, domain, base path, feed URLs |
| `.github/workflows/site.yml` | Daily fetch + build + deploy to Pages |

## How updates work

- **Automatic:** the Action runs daily at 9 AM ET (and on every push). Scheduled runs fetch new FTC/FBI alerts, commit them, rebuild, and deploy. New alerts appear on the Emerging Threats page with source links.
- **Full articles (5 min/week):** new alerts are also appended to `pending-digest.md`. Paste that file to Claude and ask for full scam pages in this repo's JSON format; add the JSON to a `scam-data-*.json` file, push, done. Then clear the digest.
- **Local preview:** `node build.mjs` then open `dist/index.html`.

## Moving to a custom domain (when you buy one)

1. In `config.json`: set `domain` to `https://yourdomain.com` and `base` to `""`.
2. Repo Settings → Pages → Custom domain → enter the domain, enable Enforce HTTPS.
3. Namecheap A records to GitHub Pages IPs: `185.199.108.153`, `.109.153`, `.110.153`, `.111.153`.
4. Push any commit (or run the workflow manually) to redeploy.
5. Google Search Console: add the domain, submit `/sitemap.xml`.

## Feed URLs

If a feed starts failing (check the Action logs), find the current RSS link at ftc.gov/stay-connected or ic3.gov and update `config.json`. Failing feeds are skipped gracefully — they never break the build.

## Monetization slots (when ready)

- **AdSense:** apply once indexed. Paste the snippet into the `layout()` function's `<head>` in `build.mjs`.
- **Affiliates:** identity-protection services fit scam pages and the report guide. The footer disclaimer already discloses affiliate links.
