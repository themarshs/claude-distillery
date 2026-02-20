#!/usr/bin/env node
/**
 * build-index.mjs — Build Orama BM25 search index from distillery output
 *
 * Usage: node build-index.mjs
 * Reads: output/{skills,rules,agents,claude-md,hooks}.json
 * Writes: output/search-index.json
 */

import { create, insert, save } from '@orama/orama';
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

const OUTPUT_DIR = 'D:/ai/distillery/output';

/** Unified schema for all asset types */
const SCHEMA = {
  type: 'enum',       // skill | rule | agent | claude-md | hook
  name: 'string',
  description: 'string',
  bodyPreview: 'string',
  headings: 'string',
  source: 'string',
  category: 'enum',
  stars: 'number',
  path: 'string',
  bodyLength: 'number',
};

function loadJSON(file) {
  return JSON.parse(readFileSync(join(OUTPUT_DIR, file), 'utf-8'));
}

function flattenHeadings(headings) {
  if (!Array.isArray(headings)) return '';
  return headings.map(h => h.text).join(' | ');
}

async function main() {
  const db = await create({ schema: SCHEMA });
  const counts = {};

  // --- Skills ---
  const skills = loadJSON('skills.json');
  for (const s of skills) {
    await insert(db, {
      type: 'skill',
      name: s.name || '',
      description: s.description || '',
      bodyPreview: s.bodyPreview || '',
      headings: flattenHeadings(s.headings),
      source: s.source || '',
      category: s.category || '',
      stars: s.stars || 0,
      path: s.path || '',
      bodyLength: s.bodyLength || 0,
    });
  }
  counts.skills = skills.length;

  // --- Rules ---
  const rules = loadJSON('rules.json');
  for (const r of rules) {
    await insert(db, {
      type: 'rule',
      name: r.name || '',
      description: '',
      bodyPreview: r.bodyPreview || '',
      headings: flattenHeadings(r.headings),
      source: r.source || '',
      category: '',
      stars: r.stars || 0,
      path: r.path || '',
      bodyLength: r.bodyLength || 0,
    });
  }
  counts.rules = rules.length;

  // --- Agents ---
  const agents = loadJSON('agents.json');
  for (const a of agents) {
    await insert(db, {
      type: 'agent',
      name: a.name || '',
      description: a.description || '',
      bodyPreview: a.bodyPreview || '',
      headings: flattenHeadings(a.headings),
      source: a.source || '',
      category: '',
      stars: a.stars || 0,
      path: a.path || '',
      bodyLength: a.bodyLength || 0,
    });
  }
  counts.agents = agents.length;

  // --- CLAUDE.md ---
  const claudeMd = loadJSON('claude-md.json');
  for (const c of claudeMd) {
    // Derive name from path (e.g. "docs/ja-JP/examples/CLAUDE.md" → "CLAUDE.md")
    const name = (c.path || '').split(/[/\\]/).pop() || 'CLAUDE.md';
    await insert(db, {
      type: 'claude-md',
      name,
      description: '',
      bodyPreview: c.bodyPreview || '',
      headings: flattenHeadings(c.headings),
      source: c.source || '',
      category: '',
      stars: c.stars || 0,
      path: c.path || '',
      bodyLength: c.bodyLength || 0,
    });
  }
  counts['claude-md'] = claudeMd.length;

  // --- Hooks ---
  const hooks = loadJSON('hooks.json');
  for (const h of hooks) {
    await insert(db, {
      type: 'hook',
      name: `${h.event}${h.matcher ? ':' + h.matcher : ''}`,
      description: `${h.event} hook${h.matcher ? ' for ' + h.matcher : ''}`,
      bodyPreview: h.command || '',
      headings: '',
      source: h.source || '',
      category: h.event || '',
      stars: h.stars || 0,
      path: h.path || '',
      bodyLength: (h.command || '').length,
    });
  }
  counts.hooks = hooks.length;

  // --- Save index ---
  const rawData = await save(db);
  const indexPath = join(OUTPUT_DIR, 'search-index.json');
  writeFileSync(indexPath, JSON.stringify(rawData));

  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const sizeMB = (readFileSync(indexPath).length / 1024 / 1024).toFixed(2);

  console.log('Index built successfully!');
  for (const [type, count] of Object.entries(counts)) {
    console.log(`  ${type}: ${count}`);
  }
  console.log(`  TOTAL: ${total}`);
  console.log(`  Index size: ${sizeMB} MB`);
}

main().catch(err => { console.error('Build failed:', err); process.exit(1); });
