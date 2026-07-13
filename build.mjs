#!/usr/bin/env node
/**
 * Scam Alert Directory — static site generator.
 * Reads config.json + data/scams/*.json + data/alerts/*.json
 * and writes a complete static site into the repo root.
 *
 * Usage:  node build.mjs
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(readFileSync(join(ROOT, "config.json"), "utf8"));
const SITE = config.domain.replace(/\/$/, "");
const BASE = (config.base || "").replace(/\/$/, ""); // e.g. "/scam-alert-directory" on github.io; "" on a custom domain
const NAME = config.siteName;
const TODAY = new Date().toISOString().slice(0, 10);
const DIST = join(ROOT, "dist");

/* ---------- load data (flat repo layout) ---------- */
const categories = readdirSync(ROOT)
  .filter((f) => /^scam-data-.*\.json$/.test(f))
  .map((f) => JSON.parse(readFileSync(join(ROOT, f), "utf8")));

const alerts = readdirSync(ROOT)
  .filter((f) => /^alert-.*\.json$/.test(f))
  .map((f) => JSON.parse(readFileSync(join(ROOT, f), "utf8")))
  .sort((a, b) => (b.date || "").localeCompare(a.date || ""));

const allScams = categories.flatMap((c) =>
  c.scams.map((s) => ({ ...s, category: c.category, categorySlug: c.categorySlug }))
);

/* ---------- helpers ---------- */
const esc = (s) =>
  String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

const badge = (t) =>
  ({
    active: '<span class="badge badge-active">Active alert</span>',
    rising: '<span class="badge badge-rising">On the rise</span>',
    classic: '<span class="badge badge-classic">Classic scam</span>',
  })[t] || "";

const flagLogo = `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="#c8102e" d="M5 2h2v20H5zM8 3h11l-3 4.5L19 12H8z"/><path fill="#ffffff" d="M5 21h2v1H5z" opacity="0"/></svg>`;

function layout({ title, description, path, body, jsonld = [], current = "" }) {
  const canonical = `${SITE}${path}`;
  const nav = [
    ["/", "Home", "home"],
    ["/emerging/", "Emerging threats", "emerging"],
    ["/categories/", "All categories", "categories"],
    ["/report/", "Report a scam", "report"],
  ]
    .map(
      ([href, label, key]) =>
        `<a href="${href}"${key === current ? ' aria-current="page"' : ""}>${label}</a>`
    )
    .join("");

  const ld = jsonld.map((o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`).join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${canonical}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(NAME)}">
<meta name="twitter:card" content="summary">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bitter:wght@600;700&family=Public+Sans:wght@400;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/style.css">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath fill='%23c8102e' d='M5 2h2v20H5zM8 3h11l-3 4.5L19 12H8z'/%3E%3C/svg%3E">
${ld}
</head>
<body>
<a class="skip-link" href="#main">Skip to content</a>
<header class="site-header">
  <div class="wrap">
    <a class="brand" href="/">${flagLogo} ${esc(NAME)}</a>
    <nav class="site-nav" aria-label="Main">${nav}</nav>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="site-footer">
  <div class="wrap">
    <div class="cols">
      <div>
        <div class="foot-head">${esc(NAME)}</div>
        <ul>
          <li><a href="/emerging/">Emerging threats</a></li>
          <li><a href="/categories/">Browse all scams</a></li>
          <li><a href="/report/">How to report a scam</a></li>
        </ul>
      </div>
      <div>
        <div class="foot-head">Official reporting channels</div>
        <ul>
          <li><a href="https://reportfraud.ftc.gov" rel="noopener">FTC — ReportFraud.ftc.gov</a></li>
          <li><a href="https://www.ic3.gov" rel="noopener">FBI — ic3.gov</a></li>
          <li><a href="https://www.identitytheft.gov" rel="noopener">IdentityTheft.gov</a></li>
        </ul>
      </div>
    </div>
    <p class="disclaimer">This site provides general consumer education and is not legal or financial advice. We are not affiliated with any government agency. If you are in immediate danger or being pressured for money right now, hang up and call your local police. Some outbound links may be affiliate links that support this site at no cost to you.</p>
  </div>
</footer>
</body>
</html>`;
}

function write(path, html) {
  if (BASE) {
    // All internal links are root-absolute (href="/..."); prefix them for
    // project-page hosting. External (https://), data:, and #anchors untouched.
    html = html.replaceAll('href="/', `href="${BASE}/`).replaceAll("fetch('/", `fetch('${BASE}/`);
  }
  const full = join(DIST, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, html);
}

const breadcrumbLd = (items) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map(([name, url], i) => ({
    "@type": "ListItem",
    position: i + 1,
    name,
    item: `${SITE}${url}`,
  })),
});

/* ---------- home ---------- */
{
  const activeScams = allScams.filter((s) => s.threat === "active");
  const catCards = categories
    .map(
      (c) => `<li class="card">
  <h3><a href="/categories/${c.categorySlug}/">${esc(c.category)}</a></h3>
  <p>${esc(c.categoryIntro.split(". ")[0])}.</p>
  <span class="count">${c.scams.length} scams explained</span>
</li>`
    )
    .join("\n");

  const activeList = activeScams
    .map(
      (s) => `<li>
  <h3><a href="/scams/${s.slug}/">${esc(s.title)}</a> ${badge(s.threat)}</h3>
  <p>${esc(s.summary)}</p>
</li>`
    )
    .join("\n");

  const body = `
<div class="hero">
  <div class="wrap">
    <p class="eyebrow">Consumer protection directory</p>
    <h1>Know the scam before it knows you.</h1>
    <p class="lede">${esc(config.description)}</p>
    <div class="search-box" role="search">
      <input id="q" type="search" placeholder="Search scams — e.g. gift card, Medicare, grandparent…" aria-label="Search scams">
      <button id="qbtn" type="button">Search</button>
    </div>
    <div id="search-results" aria-live="polite"></div>
  </div>
</div>
<div class="wrap section-pad">
  <h2>Browse by category</h2>
  <ul class="card-grid">
${catCards}
  </ul>
  <h2>Highest-activity scams right now</h2>
  <ul class="scam-list">
${activeList}
  </ul>
  <p><a href="/emerging/">See all emerging threats →</a></p>
  <div class="report-box">
    <h2>Think you've been scammed?</h2>
    <p>Acting in the first hours matters more than anything else. <a href="/report/">Follow the step-by-step reporting guide</a> — it covers freezing payments, alerting your bank, and filing with the FTC and FBI.</p>
  </div>
</div>
<script>
(function(){
  var idx=null,q=document.getElementById('q'),btn=document.getElementById('qbtn'),out=document.getElementById('search-results');
  function load(cb){ if(idx)return cb(); fetch('/search-index.json').then(r=>r.json()).then(d=>{idx=d;cb();}); }
  function run(){ var t=q.value.trim().toLowerCase(); if(!t){out.innerHTML='';return;}
    load(function(){
      var hits=idx.filter(function(s){return (s.title+' '+s.summary+' '+s.category).toLowerCase().indexOf(t)>-1;}).slice(0,8);
      out.innerHTML = hits.length
        ? '<ul>'+hits.map(function(s){return '<li><a href="'+s.url+'">'+s.title+'</a><div class="cat">'+s.category+'</div></li>';}).join('')+'</ul>'
        : '<p>No matches — try a shorter word, or <a href="/categories/">browse all categories</a>.</p>';
    });
  }
  btn.addEventListener('click',run);
  q.addEventListener('keydown',function(e){if(e.key==='Enter')run();});
})();
</script>`;

  write(
    "index.html",
    layout({
      title: `${NAME} — How Today's Scams Work & How to Beat Them`,
      description: config.description,
      path: "/",
      current: "home",
      body,
      jsonld: [
        {
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: NAME,
          url: SITE,
          description: config.description,
        },
      ],
    })
  );
}

/* ---------- categories index ---------- */
{
  const rows = categories
    .map(
      (c) => `<li class="card">
  <h3><a href="/categories/${c.categorySlug}/">${esc(c.category)}</a></h3>
  <p>${esc(c.categoryIntro)}</p>
  <span class="count">${c.scams.length} scams explained</span>
</li>`
    )
    .join("\n");

  write(
    "categories/index.html",
    layout({
      title: `All Scam Categories — ${NAME}`,
      description: `Browse every scam category we track: ${categories.map((c) => c.category).join(", ")}.`,
      path: "/categories/",
      current: "categories",
      body: `<div class="wrap section-pad">
  <nav class="breadcrumbs"><a href="/">Home</a> › Categories</nav>
  <h1>All scam categories</h1>
  <ul class="card-grid">${rows}</ul>
</div>`,
      jsonld: [breadcrumbLd([["Home", "/"], ["Categories", "/categories/"]])],
    })
  );
}

/* ---------- category pages ---------- */
for (const c of categories) {
  const rows = c.scams
    .map(
      (s) => `<li>
  <h3><a href="/scams/${s.slug}/">${esc(s.title)}</a> ${badge(s.threat)}</h3>
  <p>${esc(s.summary)}</p>
</li>`
    )
    .join("\n");

  write(
    `categories/${c.categorySlug}/index.html`,
    layout({
      title: `${c.category}: ${c.scams.length} Scams Explained — ${NAME}`,
      description: c.categoryIntro,
      path: `/categories/${c.categorySlug}/`,
      current: "categories",
      body: `<div class="wrap section-pad">
  <nav class="breadcrumbs"><a href="/">Home</a> › <a href="/categories/">Categories</a> › ${esc(c.category)}</nav>
  <h1>${esc(c.category)}</h1>
  <p class="lede">${esc(c.categoryIntro)}</p>
  <ul class="scam-list">${rows}</ul>
</div>`,
      jsonld: [
        breadcrumbLd([["Home", "/"], ["Categories", "/categories/"], [c.category, `/categories/${c.categorySlug}/`]]),
        {
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: c.category,
          itemListElement: c.scams.map((s, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: s.title,
            url: `${SITE}/scams/${s.slug}/`,
          })),
        },
      ],
    })
  );
}

/* ---------- scam pages ---------- */
for (const s of allScams) {
  const related = allScams
    .filter((x) => x.categorySlug === s.categorySlug && x.slug !== s.slug)
    .slice(0, 3);

  const body = `<div class="wrap"><article>
  <nav class="breadcrumbs"><a href="/">Home</a> › <a href="/categories/${s.categorySlug}/">${esc(s.category)}</a> › ${esc(s.title)}</nav>
  <p class="eyebrow" style="margin-top:18px">${esc(s.category)} · ${badge(s.threat)}</p>
  <h1>${esc(s.title)}</h1>
  <p class="summary">${esc(s.summary)}</p>

  <h2>How the scam works</h2>
  ${s.howItWorks.map((p) => `<p>${esc(p)}</p>`).join("\n  ")}

  <div class="red-flags">
    <h2>${flagLogo} Red flags to watch for</h2>
    <ul>${s.redFlags.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>
  </div>

  <h2>How to protect yourself</h2>
  <ul class="checks">${s.protect.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>

  <h2>If it already happened: do this now</h2>
  <ol class="steps">${s.ifHit.map((p) => `<li>${esc(p)}</li>`).join("")}</ol>

  <h2>Common questions</h2>
  <div class="faq">
    ${s.faq.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("\n    ")}
  </div>

  <div class="report-box">
    <h2>Report this scam</h2>
    <ul>
      <li>FTC: <a href="https://reportfraud.ftc.gov" rel="noopener">ReportFraud.ftc.gov</a> — the main federal fraud database</li>
      <li>FBI: <a href="https://www.ic3.gov" rel="noopener">ic3.gov</a> — especially for internet-based and large-dollar fraud</li>
      <li>Identity theft: <a href="https://www.identitytheft.gov" rel="noopener">IdentityTheft.gov</a> — free personalized recovery plan</li>
    </ul>
  </div>

  ${related.length ? `<div class="related"><h2>Related scams</h2><ul>${related.map((r) => `<li><a href="/scams/${r.slug}/">${esc(r.title)}</a></li>`).join("")}</ul></div>` : ""}
</article></div>`;

  write(
    `scams/${s.slug}/index.html`,
    layout({
      title: `${s.title}: How It Works, Red Flags & What to Do — ${NAME}`,
      description: s.summary.slice(0, 158),
      path: `/scams/${s.slug}/`,
      body,
      jsonld: [
        breadcrumbLd([["Home", "/"], [s.category, `/categories/${s.categorySlug}/`], [s.title, `/scams/${s.slug}/`]]),
        {
          "@context": "https://schema.org",
          "@type": "Article",
          headline: s.title,
          description: s.summary,
          url: `${SITE}/scams/${s.slug}/`,
          dateModified: TODAY,
          author: { "@type": "Organization", name: NAME },
          publisher: { "@type": "Organization", name: NAME },
        },
        {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: s.faq.map((f) => ({
            "@type": "Question",
            name: f.q,
            acceptedAnswer: { "@type": "Answer", text: f.a },
          })),
        },
      ],
    })
  );
}

/* ---------- emerging threats ---------- */
{
  const hot = allScams.filter((s) => s.threat !== "classic");
  const alertRows = alerts
    .map(
      (a) => `<div class="alert-row">
  <div class="date">${esc(a.date || "")} · Source: ${esc(a.source || "official alert")}</div>
  <h3>${a.url ? `<a href="${esc(a.url)}" rel="noopener">${esc(a.title)}</a>` : esc(a.title)}</h3>
  <p>${esc(a.summary || "")}</p>
</div>`
    )
    .join("\n");

  const hotRows = hot
    .map(
      (s) => `<li>
  <h3><a href="/scams/${s.slug}/">${esc(s.title)}</a> ${badge(s.threat)}</h3>
  <p>${esc(s.summary)}</p>
</li>`
    )
    .join("\n");

  write(
    "emerging/index.html",
    layout({
      title: `Emerging Scam Threats & Latest Official Alerts — ${NAME}`,
      description:
        "The newest scams and official fraud alerts from the FTC and FBI, updated automatically, explained in plain English.",
      path: "/emerging/",
      current: "emerging",
      body: `<div class="wrap section-pad">
  <nav class="breadcrumbs"><a href="/">Home</a> › Emerging threats</nav>
  <h1>Emerging threats</h1>
  <p class="lede">Scams evolve weekly. This page tracks the newest patterns and the latest official alerts so you hear about them before the scammers call.</p>
  ${alerts.length ? `<h2>Latest official alerts</h2>\n${alertRows}\n<p class="source-note">Alerts are gathered automatically from federal consumer protection feeds and linked to the original source.</p>` : ""}
  <h2>Actively spreading scams</h2>
  <ul class="scam-list">${hotRows}</ul>
</div>`,
      jsonld: [breadcrumbLd([["Home", "/"], ["Emerging threats", "/emerging/"]])],
    })
  );
}

/* ---------- report page ---------- */
{
  const body = `<div class="wrap section-pad">
  <nav class="breadcrumbs"><a href="/">Home</a> › Report a scam</nav>
  <h1>How to report a scam (and possibly get money back)</h1>
  <p class="lede">Speed beats everything. Payments can sometimes be frozen in the first hours — rarely after the first days. Work down this list in order.</p>

  <h2>Step 1 — Stop the money, today</h2>
  <ol class="steps">
    <li><strong>Paid by credit or debit card:</strong> call the number on the back of the card, report fraud, and request a chargeback and card replacement.</li>
    <li><strong>Bank transfer, Zelle, or wire:</strong> call your bank's fraud line and ask for a recall/hold on the transfer. Wire services: Western Union 1-800-448-1492, MoneyGram 1-800-926-9400.</li>
    <li><strong>Gift cards:</strong> call the issuer immediately with the card numbers — Apple 1-800-275-2273, Google Play 1-855-466-4438, Amazon 1-888-280-4331, Target 1-800-544-2943. Keep the cards and receipts.</li>
    <li><strong>Cryptocurrency:</strong> report the wallet address and transaction details to the exchange you used and include them in your FBI report below.</li>
  </ol>

  <h2>Step 2 — File the official reports</h2>
  <ol class="steps">
    <li><a href="https://reportfraud.ftc.gov" rel="noopener">ReportFraud.ftc.gov</a> — the FTC's central fraud report. Feeds law enforcement nationwide.</li>
    <li><a href="https://www.ic3.gov" rel="noopener">ic3.gov</a> — the FBI's Internet Crime Complaint Center, essential for online fraud and any large loss.</li>
    <li>Your <strong>local police department</strong> — get a report number; banks and insurers will ask for it.</li>
    <li>Your <a href="https://www.usa.gov/state-attorney-general" rel="noopener">state attorney general</a> — state-level consumer protection, often the fastest actual responders.</li>
  </ol>

  <h2>Step 3 — Protect your identity</h2>
  <ul class="checks">
    <li>If you shared your SSN, Medicare number, or bank details: get your free recovery plan at <a href="https://www.identitytheft.gov" rel="noopener">IdentityTheft.gov</a>.</li>
    <li>Freeze your credit — free at all three bureaus: <a href="https://www.equifax.com/personal/credit-report-services/credit-freeze/" rel="noopener">Equifax</a>, <a href="https://www.experian.com/freeze/center.html" rel="noopener">Experian</a>, <a href="https://www.transunion.com/credit-freeze" rel="noopener">TransUnion</a>. A freeze blocks new accounts and costs nothing.</li>
    <li>Change the passwords on your email account first, then banking — email is the master key.</li>
    <li>Medicare fraud: call 1-800-MEDICARE and the Senior Medicare Patrol at 1-877-808-2468.</li>
  </ul>

  <h2>Step 4 — Watch for round two</h2>
  <p>Scam victims are put on "sucker lists" and re-targeted, often by <strong>fake recovery services</strong> claiming they can retrieve your money for an up-front fee. Real law enforcement never charges fees. Treat every unsolicited recovery offer as the same scammers calling back.</p>

  <div class="report-box">
    <h2>One rule that beats most scams</h2>
    <p>Whoever contacts you first — hang up, look up the real number yourself, and call back. Banks, government agencies, and companies all survive that five-minute delay. Scammers don't.</p>
  </div>
</div>`;

  write(
    "report/index.html",
    layout({
      title: `How to Report a Scam & Recover Money — ${NAME}`,
      description:
        "Step-by-step guide: stop payments, file with the FTC and FBI, freeze your credit, and avoid recovery scams. Acting in the first hours matters most.",
      path: "/report/",
      current: "report",
      body,
      jsonld: [breadcrumbLd([["Home", "/"], ["Report a scam", "/report/"]])],
    })
  );
}

/* ---------- 404 ---------- */
write(
  "404.html",
  layout({
    title: `Page not found — ${NAME}`,
    description: "That page doesn't exist.",
    path: "/404.html",
    body: `<div class="wrap section-pad"><h1>Page not found</h1><p>Try the <a href="/">home page</a> or <a href="/categories/">browse all scam categories</a>.</p></div>`,
  })
);

/* ---------- search index ---------- */
mkdirSync(DIST, { recursive: true });
writeFileSync(
  join(DIST, "search-index.json"),
  JSON.stringify(
    allScams.map((s) => ({
      title: s.title,
      summary: s.summary,
      category: s.category,
      url: `/scams/${s.slug}/`,
    }))
  )
);

/* ---------- sitemap + robots ---------- */
{
  const urls = [
    "/",
    "/categories/",
    "/emerging/",
    "/report/",
    ...categories.map((c) => `/categories/${c.categorySlug}/`),
    ...allScams.map((s) => `/scams/${s.slug}/`),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${SITE}${u}</loc><lastmod>${TODAY}</lastmod></url>`).join("\n")}
</urlset>`;
  writeFileSync(join(DIST, "sitemap.xml"), xml);
  writeFileSync(join(DIST, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
}

/* ---------- static assets ---------- */
mkdirSync(join(DIST, "assets"), { recursive: true });
writeFileSync(join(DIST, "assets/style.css"), readFileSync(join(ROOT, "style.css")));
writeFileSync(join(DIST, ".nojekyll"), "");

console.log(
  `Built: ${allScams.length} scam pages, ${categories.length} category pages, ${alerts.length} alert items, home/emerging/report/404, sitemap, search index.`
);
