#!/usr/bin/env node
/**
 * distill.mjs — Claude Code 社区精华蒸馏器
 *
 * 功能：
 *   1. 从 GitHub 高星仓库批量拉取 .claude/ 目录（skills, rules, hooks, agents）
 *   2. 解析 SKILL.md frontmatter + body, rules, hooks, agents
 *   3. 去重 + 聚类 + 质量评估
 *   4. 输出结构化 JSON 供 AI Team 深度分析
 *
 * 用法：node distill.mjs [--fetch] [--parse] [--all]
 *   --fetch  拉取原始文件到 raw/
 *   --parse  解析 raw/ 生成 output/
 *   --all    两步都做（默认）
 */

import { execSync } from 'child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from 'fs';
import { join, basename, extname, relative } from 'path';

// ============================================================
// CONFIG
// ============================================================

const BASE_DIR = 'D:/ai/distillery';
const RAW_DIR = join(BASE_DIR, 'raw');
const OUTPUT_DIR = join(BASE_DIR, 'output');

// 高价值仓库列表 — 按星数排序，覆盖不同生态位
const REPOS = [
  // Tier 1: 万星级
  { owner: 'affaan-m',       repo: 'everything-claude-code',       stars: 48610, category: 'full-setup' },
  { owner: 'hesreallyhim',   repo: 'awesome-claude-code',          stars: 24345, category: 'awesome-list' },
  { owner: 'wshobson',       repo: 'agents',                       stars: 28955, category: 'framework' },
  { owner: 'sickn33',        repo: 'antigravity-awesome-skills',   stars: 13249, category: 'skills-collection' },
  { owner: 'VoltAgent',      repo: 'awesome-claude-code-subagents',stars: 10800, category: 'agents-collection' },
  { owner: 'VoltAgent',      repo: 'awesome-agent-skills',         stars: 7514,  category: 'skills-collection' },

  // Tier 2: 千星级 full-setup
  { owner: 'ChrisWiles',     repo: 'claude-code-showcase',         stars: 5339,  category: 'full-setup' },
  { owner: 'centminmod',     repo: 'my-claude-code-setup',         stars: 1890,  category: 'full-setup' },
  { owner: 'jarrodwatts',    repo: 'claude-code-config',           stars: 941,   category: 'full-setup' },
  { owner: 'iannuttall',     repo: 'dotagents',                    stars: 615,   category: 'full-setup' },
  { owner: 'rohitg00',       repo: 'awesome-claude-code-toolkit',  stars: 506,   category: 'full-setup' },
  { owner: 'fcakyon',        repo: 'claude-codex-settings',        stars: 430,   category: 'full-setup' },

  // Tier 3: 专项
  { owner: 'Jeffallan',      repo: 'claude-skills',                stars: 3341,  category: 'skills-collection' },
  { owner: 'intellectronica',repo: 'ruler',                        stars: 2472,  category: 'config-sync' },
  { owner: 'numman-ali',     repo: 'openskills',                   stars: 8363,  category: 'skills-installer' },
  { owner: 'zxdxjtu',        repo: 'claudecode-rule2hook',         stars: 407,   category: 'hooks' },
  { owner: 'gadievron',      repo: 'raptor',                       stars: 1129,  category: 'full-setup' },
  { owner: 'softaworks',     repo: 'agent-toolkit',                stars: 624,   category: 'skills-collection' },
  { owner: 'alirezarezvani', repo: 'claude-code-skill-factory',    stars: 518,   category: 'skills-builder' },

  // Tier 4: 官方一手源
  { owner: 'anthropics',     repo: 'skills',                       stars: 0,     category: 'official' },
  { owner: 'trailofbits',    repo: 'skills',                       stars: 0,     category: 'official-security' },
  { owner: 'cloudflare',     repo: 'skills',                       stars: 0,     category: 'official-cloud' },
  { owner: 'vercel-labs',    repo: 'agent-skills',                 stars: 0,     category: 'official-frontend' },

  // Tier 5: 创新架构参考
  { owner: 'volcengine',     repo: 'OpenViking',                   stars: 3078,  category: 'context-system' },
  { owner: 'NeekChaw',       repo: 'RIPER-5',                      stars: 2486,  category: 'workflow-mode' },
  { owner: 'Yeachan-Heo',    repo: 'oh-my-claudecode',             stars: 6795,  category: 'multi-agent' },
];

// 要拉取的目录/文件模式
const FETCH_PATHS = [
  '.claude/skills',
  '.claude/rules',
  '.claude/agents',
  '.claude/hooks',
  '.claude/settings.json',
  '.agents/skills',
  'skills',
  'agents',
  'rules',
  'hooks',
  'commands',
  'CLAUDE.md',
  'AGENTS.md',
  'README.md',
];

// ============================================================
// STEP 1: FETCH — git clone --depth 1 批量拉取
// ============================================================

function fetchRepos() {
  console.log('\n=== STEP 1: FETCH ===\n');

  for (const { owner, repo, stars, category } of REPOS) {
    const repoDir = join(RAW_DIR, `${owner}--${repo}`);
    const metaFile = join(repoDir, '_distillery_meta.json');

    // 跳过已拉取的（除非超过 7 天）
    if (existsSync(metaFile)) {
      const meta = JSON.parse(readFileSync(metaFile, 'utf-8'));
      const age = Date.now() - new Date(meta.fetchedAt).getTime();
      if (age < 7 * 24 * 3600 * 1000) {
        console.log(`  SKIP ${owner}/${repo} (cached ${Math.round(age / 3600000)}h ago)`);
        continue;
      }
    }

    console.log(`  FETCH ${owner}/${repo} (${stars}★, ${category})`);

    // 先清理旧目录
    try {
      execSync(`rm -rf "${repoDir}"`, { stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (e) { /* ignore */ }

    // git clone --depth 1（浅克隆，只要最新快照）
    try {
      execSync(
        `git clone --depth 1 "https://github.com/${owner}/${repo}.git" "${repoDir}"`,
        { encoding: 'utf-8', timeout: 120000, stdio: ['pipe', 'pipe', 'pipe'] }
      );
    } catch (e) {
      console.log(`    ERROR clone: ${e.message.slice(0, 80)}`);
      continue;
    }

    // 删除 .git 目录节省空间
    try {
      execSync(`rm -rf "${join(repoDir, '.git')}"`, { stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (e) { /* ignore */ }

    // 统计拉取了多少文件
    const allFiles = walkDir(repoDir);
    const mdCount = allFiles.filter(f => f.endsWith('.md')).length;
    const jsonCount = allFiles.filter(f => f.endsWith('.json')).length;

    // 写元数据
    writeFileSync(metaFile, JSON.stringify({
      owner, repo, stars, category,
      fetchedAt: new Date().toISOString(),
      totalFiles: allFiles.length,
      mdFiles: mdCount,
      jsonFiles: jsonCount,
    }, null, 2));

    console.log(`    OK: ${allFiles.length} files (${mdCount} md, ${jsonCount} json)`);
  }
}

// ============================================================
// STEP 2: PARSE — 解析原始文件，提取结构化数据
// ============================================================

function parseAll() {
  console.log('\n=== STEP 2: PARSE ===\n');

  const results = {
    skills: [],
    rules: [],
    hooks: [],
    agents: [],
    claudeMd: [],
    metadata: {
      totalRepos: 0,
      parsedAt: new Date().toISOString(),
    },
  };

  const repoDirs = readdirSync(RAW_DIR).filter(d => {
    const full = join(RAW_DIR, d);
    return statSync(full).isDirectory() && d !== '.git';
  });

  results.metadata.totalRepos = repoDirs.length;

  for (const repoDir of repoDirs) {
    const fullPath = join(RAW_DIR, repoDir);
    const metaFile = join(fullPath, '_distillery_meta.json');
    let repoMeta = { owner: 'unknown', repo: 'unknown', stars: 0, category: 'unknown' };

    if (existsSync(metaFile)) {
      repoMeta = JSON.parse(readFileSync(metaFile, 'utf-8'));
    }

    const source = `${repoMeta.owner}/${repoMeta.repo}`;

    // 递归找所有 .md 和 .json 文件
    const allFiles = walkDir(fullPath);

    for (const filePath of allFiles) {
      const rel = relative(fullPath, filePath);
      const name = basename(filePath);
      const ext = extname(filePath).toLowerCase();

      // 跳过元文件
      if (name === '_distillery_meta.json') continue;

      // SKILL.md 文件
      if (name.toLowerCase() === 'skill.md') {
        const content = readFileSync(filePath, 'utf-8');
        const parsed = parseFrontmatter(content);
        results.skills.push({
          source,
          stars: repoMeta.stars,
          category: repoMeta.category,
          path: rel,
          name: parsed.frontmatter?.name || basename(join(filePath, '..')),
          description: parsed.frontmatter?.description || '',
          frontmatter: parsed.frontmatter,
          bodyLength: parsed.body.length,
          body: parsed.body,
          bodyPreview: parsed.body.slice(0, 500),
          bodyWordCount: parsed.body.split(/\s+/).length,
          headings: extractHeadings(parsed.body),
        });
      }

      // Rules 文件
      else if (rel.includes('rules') && ext === '.md') {
        const content = readFileSync(filePath, 'utf-8');
        const parsed = parseFrontmatter(content);
        results.rules.push({
          source,
          stars: repoMeta.stars,
          path: rel,
          name: basename(filePath, '.md'),
          paths: parsed.frontmatter?.paths || null,
          bodyLength: content.length,
          body: content,
          bodyPreview: content.slice(0, 500),
          headings: extractHeadings(content),
        });
      }

      // Agents 文件
      else if ((rel.includes('agents') || name === 'AGENTS.md') && ext === '.md') {
        const content = readFileSync(filePath, 'utf-8');
        const parsed = parseFrontmatter(content);
        results.agents.push({
          source,
          stars: repoMeta.stars,
          path: rel,
          name: parsed.frontmatter?.name || basename(filePath, '.md'),
          description: parsed.frontmatter?.description || '',
          tools: parsed.frontmatter?.tools || null,
          model: parsed.frontmatter?.model || null,
          frontmatter: parsed.frontmatter,
          bodyLength: content.length,
          body: content,
          bodyPreview: content.slice(0, 500),
        });
      }

      // CLAUDE.md
      else if (name === 'CLAUDE.md') {
        const content = readFileSync(filePath, 'utf-8');
        results.claudeMd.push({
          source,
          stars: repoMeta.stars,
          path: rel,
          bodyLength: content.length,
          body: content,
          bodyPreview: content.slice(0, 1000),
          headings: extractHeadings(content),
        });
      }

      // Hooks（settings.json 中）
      else if (name === 'settings.json') {
        try {
          const content = JSON.parse(readFileSync(filePath, 'utf-8'));
          if (content.hooks) {
            for (const [event, hookList] of Object.entries(content.hooks)) {
              if (Array.isArray(hookList)) {
                for (const hook of hookList) {
                  results.hooks.push({
                    source,
                    stars: repoMeta.stars,
                    path: rel,
                    event,
                    matcher: hook.matcher || null,
                    type: hook.hooks?.[0]?.type || hook.type || 'unknown',
                    command: hook.hooks?.[0]?.command || hook.command || '',
                  });
                }
              }
            }
          }
        } catch (e) {
          // skip invalid JSON
        }
      }
    }
  }

  // 去重 — 按 name + bodyPreview 去重 skills
  results.skills = deduplicateByKey(results.skills, s => `${s.name}::${s.bodyPreview.slice(0, 100)}`);
  results.rules = deduplicateByKey(results.rules, r => `${r.name}::${r.bodyPreview.slice(0, 100)}`);
  results.agents = deduplicateByKey(results.agents, a => `${a.name}::${a.bodyPreview?.slice(0, 100)}`);

  // 按星数排序
  results.skills.sort((a, b) => b.stars - a.stars);
  results.rules.sort((a, b) => b.stars - a.stars);
  results.agents.sort((a, b) => b.stars - a.stars);
  results.hooks.sort((a, b) => b.stars - a.stars);
  results.claudeMd.sort((a, b) => b.stars - a.stars);

  // 统计
  results.metadata.skillCount = results.skills.length;
  results.metadata.ruleCount = results.rules.length;
  results.metadata.agentCount = results.agents.length;
  results.metadata.hookCount = results.hooks.length;
  results.metadata.claudeMdCount = results.claudeMd.length;

  // 聚类 — 按类别分组 skills（多标签）
  results.metadata.skillsByCategory = {};
  for (const skill of results.skills) {
    const tags = categorizeSkill(skill);
    skill.tags = tags; // attach tags to each skill
    for (const tag of tags) {
      if (!results.metadata.skillsByCategory[tag]) {
        results.metadata.skillsByCategory[tag] = 0;
      }
      results.metadata.skillsByCategory[tag]++;
    }
  }

  // 写输出
  writeFileSync(join(OUTPUT_DIR, 'skills.json'), JSON.stringify(results.skills, null, 2));
  writeFileSync(join(OUTPUT_DIR, 'rules.json'), JSON.stringify(results.rules, null, 2));
  writeFileSync(join(OUTPUT_DIR, 'agents.json'), JSON.stringify(results.agents, null, 2));
  writeFileSync(join(OUTPUT_DIR, 'hooks.json'), JSON.stringify(results.hooks, null, 2));
  writeFileSync(join(OUTPUT_DIR, 'claude-md.json'), JSON.stringify(results.claudeMd, null, 2));
  writeFileSync(join(OUTPUT_DIR, 'summary.json'), JSON.stringify(results.metadata, null, 2));

  // Auto-rebuild search index
  try {
    execSync('node build-index.mjs', { cwd: BASE_DIR, stdio: 'inherit' });
  } catch { console.warn('  ⚠ Search index rebuild failed (non-fatal)'); }

  console.log(`  Skills:    ${results.skills.length} (deduplicated)`);
  console.log(`  Rules:     ${results.rules.length}`);
  console.log(`  Agents:    ${results.agents.length}`);
  console.log(`  Hooks:     ${results.hooks.length}`);
  console.log(`  CLAUDE.md: ${results.claudeMd.length}`);
  console.log(`\n  Output written to ${OUTPUT_DIR}/`);

  return results;
}

// ============================================================
// HELPERS
// ============================================================

function parseFrontmatter(content) {
  const match = content.match(/^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)/);
  if (!match) return { frontmatter: null, body: content };

  // 简易 YAML 解析（覆盖 name, description, paths 等常见字段）
  const yamlBlock = match[1];
  const body = match[2];
  const frontmatter = {};

  // 逐行解析（不依赖 yaml 库）
  let currentKey = null;
  let currentList = null;

  for (const line of yamlBlock.split('\n')) {
    const kvMatch = line.match(/^(\w[\w-]*)\s*:\s*(.*)$/);
    if (kvMatch) {
      currentKey = kvMatch[1];
      const val = kvMatch[2].trim();

      if (val === '' || val === '|' || val === '>') {
        frontmatter[currentKey] = '';
        currentList = null;
      } else if (val.startsWith('[') && val.endsWith(']')) {
        // 内联数组
        try {
          frontmatter[currentKey] = JSON.parse(val);
        } catch {
          frontmatter[currentKey] = val;
        }
        currentList = null;
      } else if (val.startsWith('{') && val.endsWith('}')) {
        try {
          frontmatter[currentKey] = JSON.parse(val);
        } catch {
          frontmatter[currentKey] = val;
        }
        currentList = null;
      } else if (val.startsWith('"') && val.endsWith('"')) {
        frontmatter[currentKey] = val.slice(1, -1);
        currentList = null;
      } else if (val.startsWith("'") && val.endsWith("'")) {
        frontmatter[currentKey] = val.slice(1, -1);
        currentList = null;
      } else {
        frontmatter[currentKey] = val;
        currentList = null;
      }
    } else if (line.match(/^\s+-\s+/)) {
      // 列表项
      const item = line.replace(/^\s+-\s+/, '').trim().replace(/^["']|["']$/g, '');
      if (currentKey) {
        if (!Array.isArray(frontmatter[currentKey])) {
          frontmatter[currentKey] = [];
        }
        frontmatter[currentKey].push(item);
      }
    }
  }

  return { frontmatter, body };
}

function extractHeadings(content) {
  const headings = [];
  for (const line of content.split('\n')) {
    const match = line.match(/^(#{1,4})\s+(.+)/);
    if (match) {
      headings.push({ level: match[1].length, text: match[2].trim() });
    }
  }
  return headings;
}

function walkDir(dir) {
  const results = [];
  try {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      try {
        const stat = statSync(full);
        if (stat.isDirectory()) {
          results.push(...walkDir(full));
        } else if (stat.isFile()) {
          results.push(full);
        }
      } catch (e) { /* skip */ }
    }
  } catch (e) { /* skip */ }
  return results;
}

function deduplicateByKey(arr, keyFn) {
  const seen = new Set();
  return arr.filter(item => {
    const key = keyFn(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function categorizeSkill(skill) {
  const text = `${skill.name} ${skill.description} ${(skill.bodyPreview || '').slice(0, 200)}`.toLowerCase();
  const tags = [];
  if (text.match(/test|tdd|jest|vitest|cypress/)) tags.push('testing');
  if (text.match(/debug|troubleshoot|fix/)) tags.push('debugging');
  if (text.match(/deploy|ci|cd|docker|k8s|kubernetes/)) tags.push('devops');
  if (text.match(/security|auth|vuln|pentest|audit/)) tags.push('security');
  if (text.match(/react|vue|angular|css|ui|frontend|tailwind|next/)) tags.push('frontend');
  if (text.match(/api|rest|graphql|backend|server|database|sql/)) tags.push('backend');
  if (text.match(/plan|architect|design|brainstorm/)) tags.push('planning');
  if (text.match(/doc|readme|markdown|comment/)) tags.push('documentation');
  if (text.match(/git|pr|review|commit|merge/)) tags.push('git-workflow');
  if (text.match(/refactor|clean|lint|format/)) tags.push('code-quality');
  if (text.match(/search|research|crawl|scrape/)) tags.push('research');
  if (text.match(/agent|orchestrat|workflow|pipeline/)) tags.push('orchestration');
  if (text.match(/memory|context|rag|embed/)) tags.push('knowledge-management');
  if (text.match(/aws|azure|gcp|cloud|terraform/)) tags.push('cloud');
  if (text.match(/python|rust|go|java|swift|kotlin/)) tags.push('language-specific');
  return tags.length > 0 ? tags : ['general'];
}

// ============================================================
// MAIN
// ============================================================

const args = process.argv.slice(2);
const doFetch = args.includes('--fetch') || args.includes('--all') || args.length === 0;
const doParse = args.includes('--parse') || args.includes('--all') || args.length === 0;

mkdirSync(RAW_DIR, { recursive: true });
mkdirSync(OUTPUT_DIR, { recursive: true });

console.log('╔═══════════════════════════════════════════╗');
console.log('║   Claude Code Community Distillery v1.0   ║');
console.log('╚═══════════════════════════════════════════╝');
console.log(`  Repos: ${REPOS.length} | Raw: ${RAW_DIR} | Output: ${OUTPUT_DIR}`);

if (doFetch) fetchRepos();
if (doParse) parseAll();

console.log('\n✓ Done.');
