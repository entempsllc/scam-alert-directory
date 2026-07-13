#!/usr/bin/env node
/**
 * Fetches official consumer-protection RSS feeds (FTC, FBI IC3) and turns
 * new items into alert-*.json entries in the repo root, which build.mjs
 * renders on the Emerging Threats page. Zero dependencies — plain Node 18+.
 *
 * Also appends every new item to pending-digest.md — paste that file into
 * Claude to get full original articles written for the site.
 *
 * Usage:  node fetch-alerts.mjs
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, appendFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(readFileSync(join(ROOT, "config.json"), "utf8"));
const SEEN_PATH = join(ROOT, "seen.json");
const DIGEST = join(ROOT, "pending-digest.md");
const MAX_ALERT_AGE_DAYS = 60; // ignore stale items on first run
const MAX_PER_FEED = 10;

const seen = existsSync(SEEN_PATH) ? JSON.parse(readFileSync(SEEN_PATH, "utf8")) : [];

const strip = (s = "") =>
  s
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  return m ? strip(m[1]) : "";
};

function parseFeed(xml) {
  // Works for both RSS <item> and Atom <entry>
  const items = [...xml.matchAll(/<(item|entry)[\s>]([\s\S]*?)<\/\1>/gi)].map((m) => m[2]);
  return items.map((chunk) => {
    let link = tag(chunk, "link");
    if (!link) {
      const href = chunk.match(/<link[^>]*href="([^"]+)"/i);
      link = href ? href[1] : "";
    }
    return {
      title: tag(chunk, "title"),
      link,
      date: tag(chunk, "pubDate") || tag(chunk, "updated") || tag(chunk, "published"),
      description: tag(chunk, "description") || tag(chunk, "summary") || tag(chunk, "content"),
    };
  });
}

const slugify = (s) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

let added = 0;
const digestLines = [];

for (const feed of config.feeds) {
  let xml;
  try {
    const res = await fetch(feed.url, {
      headers: { "user-agent": "Mozilla/5.0 (ScamAlertDirectory feed reader)" },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    xml = await res.text();
  } catch (e) {
    console.error(`[skip] ${feed.name}: ${e.message}`);
    continue;
  }

  const items = parseFeed(xml).slice(0, MAX_PER_FEED);
  for (const item of items) {
    if (!item.title || !item.link) continue;
    if (seen.includes(item.link)) continue;

    const when = item.date ? new Date(item.date) : new Date();
    const ageDays = (Date.now() - when.getTime()) / 86400000;
    if (Number.isFinite(ageDays) && ageDays > MAX_ALERT_AGE_DAYS) {
      seen.push(item.link);
      continue;
    }

    const dateStr = isNaN(when) ? new Date().toISOString().slice(0, 10) : when.toISOString().slice(0, 10);
    const entry = {
      title: item.title,
      url: item.link,
      date: dateStr,
      source: feed.source,
      summary: item.description.slice(0, 280) + (item.description.length > 280 ? "…" : ""),
    };

    writeFileSync(join(ROOT, `alert-${dateStr}-${slugify(item.title)}.json`), JSON.stringify(entry, null, 2));
    digestLines.push(`## ${item.title}\n- Source: ${feed.source}\n- Date: ${dateStr}\n- Link: ${item.link}\n- Summary: ${entry.summary}\n`);
    seen.push(item.link);
    added++;
  }
}

writeFileSync(SEEN_PATH, JSON.stringify(seen.slice(-2000), null, 2));

if (digestLines.length) {
  appendFileSync(
    DIGEST,
    `\n# New alerts — ${new Date().toISOString().slice(0, 10)}\n\n${digestLines.join("\n")}\n`
  );
}

console.log(`${added} new alert(s) added.`);
