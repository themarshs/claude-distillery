#!/usr/bin/env node
/**
 * build-index.mjs — Build Orama hybrid search index from distillery output
 *
 * v3: BM25 full-text + vector embeddings (all-MiniLM-L6-v2, 384-dim)
 *
 * Usage: node build-index.mjs [--no-vectors]
 * Reads: output/{skills,rules,agents,claude-md,hooks}.json
 * Writes: output/search-index.json
 */

import { create, insert, save } from '@orama/orama';
import { pipeline } from '@huggingface/transformers';
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

const OUTPUT_DIR = 'D:/ai/distillery/output';
const EMBEDDING_DIM = 384;
const BATCH_SIZE = 32;

/** Unified schema for all asset types */
const SCHEMA = {
  type: 'enum',
  name: 'string',
  description: 'string',
  body: 'string',
  headings: 'string',
  tags: 'string',
  source: 'string',
  category: 'enum',
  stars: 'number',
  path: 'string',
  bodyLength: 'number',
  embedding: `vector[${EMBEDDING_DIM}]`,
};

/** Schema without vector field (for --no-vectors mode) */
const SCHEMA_NO_VECTORS = { ...SCHEMA };
delete SCHEMA_NO_VECTORS.embedding;

/**
 * Hybrid tokenizer: Latin + CJK in a single pass.
 */
function createHybridTokenizer() {
  const segmenters = {
    zh: new Intl.Segmenter('zh', { granularity: 'word' }),
    ja: new Intl.Segmenter('ja', { granularity: 'word' }),
    ko: new Intl.Segmenter('ko', { granularity: 'word' }),
  };
  const CJK_RE = /[\u2E80-\u9FFF\uF900-\uFAFF\u3040-\u309F\u30A0-\u30FF\uAC00-\uD7AF]/;

  return {
    language: 'multilingual',
    normalizationCache: new Map(),
    tokenize(raw) {
      if (!raw || typeof raw !== 'string') return [];
      const text = raw.toLowerCase();
      if (!CJK_RE.test(text)) {
        return text.split(/[\s\p{P}\p{S}]+/u).filter(t => t.length > 1);
      }
      const tokens = [];
      try {
        for (const seg of segmenters.zh.segment(text)) {
          if (seg.isWordLike && seg.segment.trim().length > 0) {
            tokens.push(seg.segment.trim());
          }
        }
      } catch {
        const parts = text.split(/[\s\p{P}\p{S}]+/u).filter(Boolean);
        for (const part of parts) {
          if (CJK_RE.test(part)) {
            for (let i = 0; i < part.length - 1; i++) tokens.push(part.slice(i, i + 2));
          } else if (part.length > 1) tokens.push(part);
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

/**
 * Build embedding input text from document fields.
 * Prioritize name + description + headings (model max 256 tokens ≈ 400 chars).
 * Add body prefix if space remains.
 */
function buildEmbeddingText(doc) {
  const parts = [doc.name, doc.description, doc.headings].filter(Boolean);
  let text = parts.join('. ');
  // Add body prefix if under 400 chars
  if (text.length < 400 && doc.body) {
    text += ' ' + doc.body.slice(0, 400 - text.length);
  }
  return text.slice(0, 500); // hard cap at 500 chars
}

/**
 * Generate embeddings in batches. Returns array of Float32Array.
 */
async function batchEmbed(extractor, texts) {
  const embeddings = [];
  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE);
    const results = await extractor(batch, { pooling: 'mean', normalize: true });
    // results.data is a flat Float32Array of [batchSize * 384]
    for (let j = 0; j < batch.length; j++) {
      const start = j * EMBEDDING_DIM;
      embeddings.push(Array.from(results.data.slice(start, start + EMBEDDING_DIM)));
    }
    if (i % (BATCH_SIZE * 10) === 0 && i > 0) {
      console.log(`    Embedded ${i}/${texts.length}...`);
    }
  }
  return embeddings;
}

async function main() {
  const noVectors = process.argv.includes('--no-vectors');
  const schema = noVectors ? SCHEMA_NO_VECTORS : SCHEMA;
  const tokenizer = createHybridTokenizer();
  const db = await create({ schema, components: { tokenizer } });
  const counts = {};

  // Load embedding model (unless --no-vectors)
  let extractor = null;
  if (!noVectors) {
    console.log('Loading embedding model (Xenova/all-MiniLM-L6-v2)...');
    extractor = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2');
    console.log('Model loaded.');
  }

  // Collect all documents first (for batch embedding)
  const allDocs = [];

  // --- Skills ---
  const skills = loadJSON('skills.json');
  for (const s of skills) {
    allDocs.push({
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
    allDocs.push({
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
    allDocs.push({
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
    allDocs.push({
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
    allDocs.push({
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

  // --- Generate embeddings ---
  let embeddings = null;
  if (extractor) {
    console.log(`Generating embeddings for ${allDocs.length} documents...`);
    const texts = allDocs.map(d => buildEmbeddingText(d));
    const startTime = Date.now();
    embeddings = await batchEmbed(extractor, texts);
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`  Embeddings done in ${elapsed}s`);
  }

  // --- Insert into index ---
  console.log('Inserting into Orama index...');
  for (let i = 0; i < allDocs.length; i++) {
    const doc = { ...allDocs[i] };
    if (embeddings) doc.embedding = embeddings[i];
    await insert(db, doc);
  }

  // --- Save index ---
  const rawData = await save(db);
  const indexPath = join(OUTPUT_DIR, 'search-index.json');
  writeFileSync(indexPath, JSON.stringify(rawData));

  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const sizeMB = (readFileSync(indexPath).length / 1024 / 1024).toFixed(2);

  console.log(`\nIndex built successfully! (v3: BM25 + vectors + CJK)`);
  for (const [type, count] of Object.entries(counts)) {
    console.log(`  ${type}: ${count}`);
  }
  console.log(`  TOTAL: ${total}`);
  console.log(`  Index size: ${sizeMB} MB`);
  console.log(`  Vectors: ${embeddings ? 'yes (' + EMBEDDING_DIM + '-dim)' : 'no (--no-vectors)'}`);
}

main().catch(err => { console.error('Build failed:', err); process.exit(1); });
