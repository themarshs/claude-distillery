#!/usr/bin/env node
/**
 * search.mjs — Hybrid search (BM25 + vector) over distillery assets
 *
 * v3: Orama hybrid mode — BM25 full-text + cosine similarity
 *
 * Usage: node search.mjs "query" [options]
 *   --type <type>          Filter: skill, rule, agent, claude-md, hook
 *   --top <n>              Results count (default: 10)
 *   --tag <tag>            Filter by tag (e.g. testing, security)
 *   --category <cat>       Filter by source repo category
 *   --min-stars <n>        Minimum GitHub stars
 *   --source <owner/repo>  Filter by source repository
 *   --mode <mode>          Search mode: hybrid (default), fulltext, vector
 *   --json                 JSON output
 *   -h, --help             Show help
 */

import { create, load, search } from '@orama/orama';
import { pipeline } from '@huggingface/transformers';
import { readFileSync } from 'fs';
import { join } from 'path';

const OUTPUT_DIR = 'D:/ai/distillery/output';
const EMBEDDING_DIM = 384;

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

/** Fallback schema if index was built without vectors */
const SCHEMA_NO_VECTORS = { ...SCHEMA };
delete SCHEMA_NO_VECTORS.embedding;

/** CJK-aware tokenizer (must match build-index.mjs) */
function createHybridTokenizer() {
  const segmenter = new Intl.Segmenter('zh', { granularity: 'word' });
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
        for (const seg of segmenter.segment(text)) {
          if (seg.isWordLike && seg.segment.trim().length > 0) {
            tokens.push(seg.segment.trim());
          }
        }
      } catch {
        return text.split(/[\s\p{P}\p{S}]+/u).filter(t => t.length > 1);
      }
      return tokens.filter(t => t.length > 0);
    },
  };
}

const TYPE_MAP = {
  skills: 'skill', skill: 'skill',
  rules: 'rule', rule: 'rule',
  agents: 'agent', agent: 'agent',
  'claude-md': 'claude-md', claudemd: 'claude-md',
  hooks: 'hook', hook: 'hook',
};

function parseArgs(argv) {
  const args = { query: '', type: null, top: 10, tag: null, category: null, minStars: 0, source: null, mode: 'hybrid', json: false };
  const positional = [];

  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if ((arg === '--type' || arg === '-t') && argv[i + 1]) {
      const raw = argv[++i].toLowerCase();
      args.type = TYPE_MAP[raw] || raw;
    }
    else if (arg === '--top' && argv[i + 1]) args.top = parseInt(argv[++i], 10);
    else if (arg === '--tag' && argv[i + 1]) args.tag = argv[++i].toLowerCase();
    else if (arg === '--category' && argv[i + 1]) args.category = argv[++i];
    else if (arg === '--min-stars' && argv[i + 1]) args.minStars = parseInt(argv[++i], 10);
    else if (arg === '--source' && argv[i + 1]) args.source = argv[++i];
    else if (arg === '--mode' && argv[i + 1]) args.mode = argv[++i].toLowerCase();
    else if (arg === '--json') args.json = true;
    else if (arg === '--help' || arg === '-h') { printHelp(); process.exit(0); }
    else positional.push(arg);
  }

  args.query = positional.join(' ');
  return args;
}

function printHelp() {
  console.log(`
Distillery Search v3 — Hybrid search (BM25 + vector) over 2,000+ community assets

Usage: node search.mjs "query" [options]

Options:
  --type, -t <type>      Filter by type: skill, rule, agent, claude-md, hook
  --top <n>              Number of results (default: 10)
  --tag <tag>            Filter by tag (testing, security, frontend, etc.)
  --category <cat>       Filter by source repo category (full-setup, etc.)
  --min-stars <n>        Minimum GitHub stars
  --source <owner/repo>  Filter by source repository
  --mode <mode>          Search mode: hybrid (default), fulltext, vector
  --json                 Output as JSON array
  -h, --help             Show this help

Search modes:
  hybrid     BM25 + vector similarity (best quality, slower first run)
  fulltext   BM25 only (fast, keyword-based)
  vector     Vector similarity only (semantic, concept-based)

Examples:
  node search.mjs "security review"
  node search.mjs "how to handle errors" --mode hybrid
  node search.mjs "testing" --type skill --mode fulltext
  node search.mjs "密钥管理" --json
`);
}

/** Singleton embedding model — loaded once, reused across queries */
let _extractor = null;
async function getExtractor() {
  if (!_extractor) {
    _extractor = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2');
  }
  return _extractor;
}

/** Generate query embedding */
async function embedQuery(text) {
  const extractor = await getExtractor();
  const result = await extractor(text, { pooling: 'mean', normalize: true });
  return Array.from(result.data.slice(0, EMBEDDING_DIM));
}

async function main() {
  const args = parseArgs(process.argv);

  if (!args.query) {
    printHelp();
    process.exit(1);
  }

  // Load pre-built index
  const indexPath = join(OUTPUT_DIR, 'search-index.json');
  let rawData;
  try {
    rawData = JSON.parse(readFileSync(indexPath, 'utf-8'));
  } catch {
    console.error('Index not found. Run: node build-index.mjs');
    process.exit(1);
  }

  // Detect if index has vectors by checking the raw data
  const hasVectors = JSON.stringify(rawData).includes('"embedding"');
  const schema = hasVectors ? SCHEMA : SCHEMA_NO_VECTORS;

  // If user wants hybrid/vector but index has no vectors, fall back to fulltext
  let effectiveMode = args.mode;
  if (!hasVectors && (effectiveMode === 'hybrid' || effectiveMode === 'vector')) {
    console.error(`Note: Index has no vectors. Falling back to fulltext mode.`);
    console.error(`  Rebuild with vectors: node build-index.mjs`);
    effectiveMode = 'fulltext';
  }

  const tokenizer = createHybridTokenizer();
  const db = await create({ schema, components: { tokenizer } });
  await load(db, rawData);

  // Build where clause
  const where = {};
  if (args.type) where.type = { eq: args.type };
  if (args.minStars) where.stars = { gte: args.minStars };
  if (args.category) where.category = { eq: args.category };

  // Build search params based on mode
  const limit = Math.max(args.top * 3, 50);
  let searchParams;

  if (effectiveMode === 'hybrid') {
    const queryVec = await embedQuery(args.query);
    searchParams = {
      mode: 'hybrid',
      term: args.query,
      properties: ['name', 'description', 'body', 'headings', 'tags'],
      boost: { name: 3, description: 2, headings: 1.5, tags: 1.5, body: 1 },
      vector: { value: queryVec, property: 'embedding' },
      hybridWeights: { text: 0.6, vector: 0.4 },
      similarity: 0.3, // low threshold to get enough candidates for re-ranking
      limit,
    };
  } else if (effectiveMode === 'vector') {
    const queryVec = await embedQuery(args.query);
    searchParams = {
      mode: 'vector',
      vector: { value: queryVec, property: 'embedding' },
      similarity: 0.3,
      limit,
    };
  } else {
    // fulltext
    searchParams = {
      term: args.query,
      properties: ['name', 'description', 'body', 'headings', 'tags'],
      boost: { name: 3, description: 2, headings: 1.5, tags: 1.5, body: 1 },
      limit,
    };
  }

  if (Object.keys(where).length > 0) searchParams.where = where;

  const results = await search(db, searchParams);

  // Post-filter and re-rank with stars bonus (15%)
  let hits = results.hits
    .filter(h => {
      if (args.source && !h.document.source.includes(args.source)) return false;
      if (args.tag && !h.document.tags.includes(args.tag)) return false;
      return true;
    })
    .map(h => ({
      ...h.document,
      searchScore: h.score,
      finalScore: h.score * 0.85 + Math.log10(Math.max(h.document.stars, 1)) * 0.15,
    }))
    .sort((a, b) => b.finalScore - a.finalScore)
    .slice(0, args.top);

  // Output
  if (args.json) {
    const output = hits.map(({ body, embedding, ...rest }) => rest);
    console.log(JSON.stringify(output, null, 2));
    return;
  }

  if (hits.length === 0) {
    console.log(`No results for "${args.query}"`);
    return;
  }

  const modeLabel = effectiveMode === 'hybrid' ? 'hybrid (BM25+vector)' : effectiveMode;
  console.log(`\n${hits.length} results for "${args.query}" [${modeLabel}] (${results.count} total matches)\n`);

  // Table output
  const W = { rank: 4, score: 8, type: 10, stars: 7, name: 30, source: 32 };
  console.log(
    '#'.padEnd(W.rank) +
    'Score'.padEnd(W.score) +
    'Type'.padEnd(W.type) +
    'Stars'.padEnd(W.stars) +
    'Name'.padEnd(W.name) +
    'Source'
  );
  console.log('-'.repeat(W.rank + W.score + W.type + W.stars + W.name + W.source));

  for (let i = 0; i < hits.length; i++) {
    const h = hits[i];
    console.log(
      String(i + 1).padEnd(W.rank) +
      h.finalScore.toFixed(2).padEnd(W.score) +
      h.type.padEnd(W.type) +
      String(h.stars).padEnd(W.stars) +
      (h.name || '').slice(0, W.name - 2).padEnd(W.name) +
      (h.source || '')
    );
  }

  // Preview of top result
  if (hits[0]?.body) {
    console.log(`\n--- Top result preview [${hits[0].name}] ---`);
    console.log(hits[0].body.slice(0, 400));
    if (hits[0].body.length > 400) console.log('...');
  }
}

main().catch(err => { console.error('Search failed:', err); process.exit(1); });
