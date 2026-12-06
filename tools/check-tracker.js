#!/usr/bin/env node
/*
 * ANJRPC Litigation Tracker — pre-publish sanity + length check.
 *
 * Run from the sandbox BEFORE publishing, every run:
 *   node "/sessions/<session>/mnt/Litigation Tracker/check-tracker.js"
 *
 * Exits 0 = safe to publish. Exits 1 = DO NOT PUBLISH until fixed.
 *
 * Checks:
 *   1. CASES and MILESTONES still parse as JavaScript (a syntax error
 *      silently blanks the whole dashboard and the live page renders empty).
 *   2. No entry is missing required fields.
 *   3. No duplicate case IDs.
 *   4. Enough colors in COLORS for the number of distinct categories.
 *   5. LENGTH CAP — no case summary and no milestone desc over MAX_CHARS.
 *      This is the guardrail against the daily-append problem: re-verifying
 *      a quiet docket must REPLACE the existing status sentence, never add
 *      a new one alongside it.
 */

const fs = require('fs');
const path = require('path');

// House style (set by Kathy, Sept 20 2026): the Details panel is a briefing,
// not a docket log. ~4 sentences: what it challenges, where it stands, the
// next date, and what it means for members. ANJRPC-party cases (the three
// with anjrpc: true) get roughly double the room.
const MAX_CHARS = 1200;           // hard cap for ordinary case summaries
const MAX_CHARS_ANJRPC = 2200;    // hard cap for ANJRPC-party case summaries
const MAX_CHARS_MILESTONE = 900;  // timeline entries — one event, why it matters
const WARN_RATIO = 0.85;          // warn at 85% of the applicable cap

const file = process.argv[2] || path.join(__dirname, 'anjrpc-litigation-tracker.html');
const html = fs.readFileSync(file, 'utf8');

const i = html.indexOf('const CASES');
const j = html.indexOf('const MILESTONES');
const k = html.indexOf('];', j);
if (i === -1 || j === -1 || k === -1) {
  console.error('FAIL: could not locate the CASES / MILESTONES arrays in ' + file);
  process.exit(1);
}

let CASES, MILESTONES;
try {
  ({ CASES, MILESTONES } = new Function(html.slice(i, k + 2) + '; return { CASES, MILESTONES };')());
} catch (e) {
  console.error('FAIL: CASES/MILESTONES do not parse — the dashboard would render EMPTY.');
  console.error('  ' + e.message);
  process.exit(1);
}

let failed = false;
const fail = (m) => { console.error('FAIL: ' + m); failed = true; };

console.log('CASES: ' + CASES.length + '   MILESTONES: ' + MILESTONES.length);

// 2. required fields
const required = ['id', 'name', 'court', 'category', 'summary', 'status', 'statusClass', 'statusGroup', 'lastDate'];
CASES.forEach((c) => {
  const missing = required.filter((f) => !c[f]);
  if (missing.length) fail('case ' + (c.id || c.name || '?') + ' missing: ' + missing.join(', '));
});
MILESTONES.forEach((m, n) => {
  if (!m.date || !m.title || !m.desc) fail('milestone #' + n + ' missing date/title/desc');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(m.date || '')) fail('milestone #' + n + ' has a malformed date: ' + m.date);
});

// 3. duplicate IDs
const seen = new Set();
CASES.forEach((c) => {
  if (seen.has(c.id)) fail('duplicate case id: ' + c.id);
  seen.add(c.id);
});

// 4. colors vs categories
const cats = new Set(CASES.map((c) => c.category));
const colorLine = html.match(/const COLORS\s*=\s*\[(.*?)\]/s);
const colorCount = colorLine ? colorLine[1].split(',').length : 0;
console.log('categories: ' + cats.size + '   COLORS: ' + colorCount);
if (colorCount && cats.size > colorCount) {
  fail('more categories (' + cats.size + ') than COLORS (' + colorCount + ') — add more colors or reuse a category');
}

// 5. LENGTH CAP
const entries = []
  .concat(CASES.map((c) => ({
    kind: 'summary',
    label: c.name + (c.anjrpc ? ' [ANJRPC]' : ''),
    len: c.summary.length,
    cap: c.anjrpc ? MAX_CHARS_ANJRPC : MAX_CHARS,
  })))
  .concat(MILESTONES.map((m) => ({ kind: 'desc', label: m.title, len: m.desc.length, cap: MAX_CHARS_MILESTONE })))
  .sort((a, b) => b.len / b.cap - a.len / a.cap);

console.log('\nLongest entries (relative to their cap):');
entries.slice(0, 8).forEach((e) => {
  const flag = e.len > e.cap ? '  <<< OVER CAP ' + e.cap
    : (e.len > e.cap * WARN_RATIO ? '  <-- approaching cap ' + e.cap : '');
  console.log('  ' + String(e.len).padStart(6) + '  ' + e.kind.padEnd(7) + '  ' + e.label.slice(0, 55) + flag);
});

const over = entries.filter((e) => e.len > e.cap);
if (over.length) {
  console.error('');
  over.forEach((e) => fail(e.kind + ' over ' + e.cap + ' chars (' + e.len + '): ' + e.label));
  console.error('\nThis is the daily-append problem. Condense it NOW, in this run:');
  console.error('  - House style: ~4 sentences. What it challenges, where it stands, the next');
  console.error('    date, and what it means for members. Keep deadlines and enforcement status.');
  console.error('  - Cut ECF-number narration, counsel names, and procedural archaeology. A quiet');
  console.error('    docket gets ONE status sentence, rewritten each run — never one appended.');
  console.error('  - Report the before/after lengths in the run report.');
}

const total = CASES.reduce((a, c) => a + c.summary.length, 0);
console.log('\nTotal summary chars: ' + total);

if (failed) {
  console.error('\n=== CHECK FAILED — DO NOT PUBLISH UNTIL FIXED ===');
  process.exit(1);
}
console.log('\n=== ALL CHECKS PASSED — safe to publish ===');
