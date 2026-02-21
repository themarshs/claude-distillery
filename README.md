# claude-distillery

Hybrid search (BM25 + vector embeddings) over 2,130+ community Claude Code assets extracted from 26 high-star GitHub repositories.

## What's Inside

- **1,350 Skills** — SKILL.md workflow definitions
- **294 Rules** — Behavioral rules (.claude/rules/)
- **435 Agents** — Agent definitions (.claude/agents/)
- **51 CLAUDE.md** — Project instruction files
- **7 Hooks** — Event-driven automations

## Quick Start

```bash
npm install
node build-index.mjs        # Build search index (~18s, downloads model on first run)
node search.mjs "security review" --top 5
```

## Search CLI

```bash
node search.mjs "query" [options]

Options:
  --type, -t <type>      Filter: skill, rule, agent, claude-md, hook
  --top <n>              Results (default: 10)
  --tag <tag>            Filter by tag (testing, security, frontend, etc.)
  --category <cat>       Filter by source repo category
  --min-stars <n>        Minimum GitHub stars
  --source <owner/repo>  Filter by source repo
  --mode <mode>          Search mode: hybrid (default), fulltext, vector
  --json                 JSON output
```

### Search Modes

| Mode | Best For | Speed |
|------|----------|-------|
| `hybrid` (default) | Best quality — keywords + semantics | ~3s first query |
| `fulltext` | Exact keyword matching | Instant |
| `vector` | Concept/intent matching ("how to handle errors") | ~3s first query |

### Examples

```bash
node search.mjs "security review"                          # hybrid (default)
node search.mjs "how to handle errors" --mode hybrid       # natural language
node search.mjs "UI components" --mode vector              # concept matching
node search.mjs "testing" --type skill --mode fulltext     # fast keyword search
node search.mjs "密钥管理" --top 5                          # CJK support
node search.mjs "docker" --tag devops --min-stars 1000
```

## Rebuild

```bash
# Re-fetch raw data from GitHub (requires GITHUB_TOKEN)
node distill.mjs --fetch

# Re-parse raw → output JSON + auto-rebuild search index
node distill.mjs --parse

# Both steps
node distill.mjs --all

# Rebuild search index only (with vector embeddings)
node build-index.mjs

# Rebuild without vectors (faster, smaller index)
node build-index.mjs --no-vectors
```

## Architecture

- **Orama** — BM25 full-text search with CJK tokenizer (Intl.Segmenter)
- **all-MiniLM-L6-v2** — 384-dim sentence embeddings via @huggingface/transformers
- **Hybrid ranking** — `text: 0.6, vector: 0.4` weights, then `score * 0.85 + log10(stars) * 0.15`
- **Field boosts** — name (3x) > description (2x) > headings/tags (1.5x) > body (1x)
