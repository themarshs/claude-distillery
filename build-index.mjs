#!/usr/bin/env node
/**
 * build-index.mjs — Build Orama BM25 search index from distillery output
 *
 * v2: Full body indexing, multi-tags, CJK tokenizer, stars weight tuned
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
  body: 'string',     // FULL body text (v2: no longer truncated)
  headings: 'string',
  tags: 'string',     // multi-tag string, space-separated for BM25 matching
  source: 'string',
  category: 'enum',   // source repo category (full-setup, skills-collection, etc.)
  stars: 'number',
  path: 'string',
  bodyLength: 'number',
};

/**
 * Hybrid tokenizer: handles Latin (whitespace split + lowering) and
 * CJK (Intl.Segmenter word-level segmentation) in a single pass.
 */
function createHybridTokenizer() {
  // Intl.Segmenter is available in Node 16+
  const segmenters = {
    zh: new Intl.Segmenter('zh', { granularity: 'word' }),
    ja: new Intl.Segmenter('ja', { granularity: 'word' }),
    ko: new Intl.Segmenter('ko', { granularity: 'word' }),
  };

  // CJK Unicode ranges
  const CJK_RE = /[\u2E80-\u9FFF\uF900-\uFAFF\u3040-\u309F\u30A0-\u30FF\uAC00-\uD7AF]/;

  return {
    language: 'multilingual',
    normalizationCache: new Map(),
    tokenize(raw) {
      if (!raw || typeof raw !== 'string') return [];
      const text = raw.toLowerCase();

      // If no CJK characters, use fast Latin path
      if (!CJK_RE.test(text)) {
        return text
          .split(/[\s\p{P}\p{S}]+/u)
          .filter(t => t.length > 1);
      }

      // Mixed content: segment with Intl.Segmenter (Chinese as default)
      const tokens = [];
      try {
        for (const seg of segmenters.zh.segment(text)) {
          if (seg.isWordLike && seg.segment.trim().length > 0) {
            tokens.push(seg.segment.trim());
          }
        }
      } catch {
        // Fallback: character-level bigrams for CJK + whitespace split for Latin
        const parts = text.split(/[\s\p{P}\p{S}]+/u).filter(Boolean);
        for (const part of parts) {
          if (CJK_RE.test(part)) {
            for (let i = 0; i < part.length - 1; i++) {
              tokens.push(part.slice(i, i + 2));
            }
          } else if (part.length > 1) {
            tokens.push(part);
          }
        }
      }
      return tokens.filter(t => t.length > 0);
    },
  };
}

function loadJSON(file) {
  return JSON.parse(readFileSync(join(OUTPUT_DIR, file), 'utf-8'));
}

function flattenHeadings(headings) {
  if (!Array.isArray(headings)) return '';
  return headings.map(h => h.text).join(' | ');
}

async function main() {
  const tokenizer = createHybridTokenizer();
  const db = await create({ schema: SCHEMA, components: { tokenizer } });
  const counts = {};

  // --- Skills ---
  const skills = loadJSON('skills.json');
  for (const s of skills) {
    await insert(db, {
      type: 'skill',
      name: s.name || '',
      description: s.description || '',
      body: s.body || s.bodyPreview || '',
      headings: flattenHeadings(s.headings),
      tags: Array.isArray(s.tags) ? s.tags.join(' ') : (s.category || ''),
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
      body: r.body || r.bodyPreview || '',
      headings: flattenHeadings(r.headings),
      tags: '',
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
      body: a.body || a.bodyPreview || '',
      headings: flattenHeadings(a.headings),
      tags: '',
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
    const name = (c.path || '').split(/[/\\]/).pop() || 'CLAUDE.md';
    await insert(db, {
      type: 'claude-md',
      name,
      description: '',
      body: c.body || c.bodyPreview || '',
      headings: flattenHeadings(c.headings),
      tags: '',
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
      body: h.command || '',
      headings: '',
      tags: '',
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

  console.log('Index built successfully! (v2: full-text + CJK + multi-tags)');
  for (const [type, count] of Object.entries(counts)) {
    console.log(`  ${type}: ${count}`);
  }
  console.log(`  TOTAL: ${total}`);
  console.log(`  Index size: ${sizeMB} MB`);
}

main().catch(err => { console.error('Build failed:', err); process.exit(1); });
