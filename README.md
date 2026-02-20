# claude-distillery

BM25 full-text search over 2,130+ community Claude Code assets extracted from 26 high-star GitHub repositories.

## What's Inside

- **1,350 Skills** — SKILL.md workflow definitions
- **294 Rules** — Behavioral rules (.claude/rules/)
- **435 Agents** — Agent definitions (.claude/agents/)
- **51 CLAUDE.md** — Project instruction files
- **7 Hooks** — Event-driven automations

## Quick Start

```bash
npm install
node search.mjs "security review" --top 5
```

## Search CLI

```bash
node search.mjs "query" [options]

Options:
  --type, -t <type>      Filter: skill, rule, agent, claude-md, hook
  --top <n>              Results (default: 10)
  --category <cat>       Filter by category
  --min-stars <n>        Minimum GitHub stars
  --source <owner/repo>  Filter by source repo
  --json                 JSON output
```

### Examples

```bash
node search.mjs "testing" --type skill --top 5
node search.mjs "docker" --min-stars 1000
node search.mjs "error handling" --json
```

## Rebuild

```bash
# Re-fetch raw data from GitHub (requires GITHUB_TOKEN)
node distill.mjs --fetch

# Re-parse raw → output JSON + auto-rebuild search index
node distill.mjs --parse

# Both steps
node distill.mjs --all

# Rebuild search index only
node build-index.mjs
```

## Ranking

`finalScore = bm25 * 0.7 + log10(stars) * 0.3`

- BM25 relevance dominant (70%), GitHub stars as quality tiebreaker (30%, log-scaled)
- Field boosts: name (3x) > description (2x) > headings (1.5x) > body (1x)
