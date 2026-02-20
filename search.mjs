#!/usr/bin/env node
/**
 * search.mjs — BM25 full-text search over distillery assets
 *
 * Usage: node search.mjs "query" [options]
 *   --type <type>          Filter: skill, rule, agent, claude-md, hook
 *   --top <n>              Results count (default: 10)
 *   --category <cat>       Filter by category
 *   --min-stars <n>        Minimum GitHub stars
 *   --source <owner/repo>  Filter by source repository
 *   --json                 JSON output
 *   -h, --help             Show help
 */

import { create, load, search } from '@orama/orama';
import { readFileSync } from 'fs';
import { join } from 'path';

const OUTPUT_DIR = 'D:/ai/distillery/output';

const SCHEMA = {
  type: 'enum',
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

/** Normalize plural type names to singular */
const TYPE_MAP = {
  skills: 'skill', skill: 'skill',
  rules: 'rule', rule: 'rule',
  agents: 'agent', agent: 'agent',
  'claude-md': 'claude-md', claudemd: 'claude-md',
  hooks: 'hook', hook: 'hook',
};

function parseArgs(argv) {
  const args = { query: '', type: null, top: 10, category: null, minStars: 0, source: null, json: false };
  const positional = [];

  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if ((arg === '--type' || arg === '-t') && argv[i + 1]) {
      const raw = argv[++i].toLowerCase();
      args.type = TYPE_MAP[raw] || raw;
    }
    else if (arg === '--top' && argv[i + 1]) args.top = parseInt(argv[++i], 10);
    else if (arg === '--category' && argv[i + 1]) args.category = argv[++i];
    else if (arg === '--min-stars' && argv[i + 1]) args.minStars = parseInt(argv[++i], 10);
    else if (arg === '--source' && argv[i + 1]) args.source = argv[++i];
    else if (arg === '--json') args.json = true;
    else if (arg === '--help' || arg === '-h') { printHelp(); process.exit(0); }
    else positional.push(arg);
  }

  args.query = positional.join(' ');
  return args;
}

function printHelp() {
  console.log(`
Distillery Search — BM25 full-text search over 2,000+ community assets

Usage: node search.mjs "query" [options]

Options:
  --type, -t <type>      Filter by type: skill, rule, agent, claude-md, hook
  --top <n>              Number of results (default: 10)
  --category <cat>       Filter by category (e.g. testing, full-setup)
  --min-stars <n>        Minimum GitHub stars
  --source <owner/repo>  Filter by source repository
  --json                 Output as JSON array
  -h, --help             Show this help

Examples:
  node search.mjs "security review"
  node search.mjs "testing" --type skills --top 5
  node search.mjs "docker" --min-stars 1000
  node search.mjs "error handling" --json
`);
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
  const db = await create({ schema: SCHEMA });
  await load(db, rawData);

  // Build where clause for enum/number fields
  const where = {};
  if (args.type) where.type = { eq: args.type };
  if (args.minStars) where.stars = { gte: args.minStars };
  if (args.category) where.category = { eq: args.category };

  // BM25 search with field boosts
  const searchParams = {
    term: args.query,
    properties: ['name', 'description', 'bodyPreview', 'headings'],
    boost: { name: 3, description: 2, headings: 1.5, bodyPreview: 1 },
    limit: Math.max(args.top * 3, 50), // over-fetch for re-ranking
  };
  if (Object.keys(where).length > 0) searchParams.where = where;

  const results = await search(db, searchParams);

  // Post-filter (source is a string, can't use where) and re-rank
  let hits = results.hits
    .filter(h => {
      if (args.source && !h.document.source.includes(args.source)) return false;
      return true;
    })
    .map(h => ({
      ...h.document,
      bm25Score: h.score,
      finalScore: h.score * 0.7 + Math.log10(Math.max(h.document.stars, 1)) * 0.3,
    }))
    .sort((a, b) => b.finalScore - a.finalScore)
    .slice(0, args.top);

  // Output
  if (args.json) {
    console.log(JSON.stringify(hits, null, 2));
    return;
  }

  if (hits.length === 0) {
    console.log(`No results for "${args.query}"`);
    return;
  }

  console.log(`\n${hits.length} results for "${args.query}" (${results.count} total matches)\n`);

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
  if (hits[0]?.bodyPreview) {
    console.log(`\n--- Top result preview [${hits[0].name}] ---`);
    console.log(hits[0].bodyPreview.slice(0, 300));
    if (hits[0].bodyPreview.length > 300) console.log('...');
  }
}

main().catch(err => { console.error('Search failed:', err); process.exit(1); });
