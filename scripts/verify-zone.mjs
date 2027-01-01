#!/usr/bin/env node
/**
 * Multi-OS Hard Zone Isolation Checker (`scripts/verify-zone.mjs`)
 * Zero external dependencies. Enforces os-zones.json across working tree,
 * staged commits, git pushes, and GitHub Actions PR/push ranges.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const RED = '\x1b[31m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const CYAN = '\x1b[36m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';

const REPO_ROOT = execGit(['rev-parse', '--show-toplevel']).trim();
const MANIFEST_PATH = path.join(REPO_ROOT, 'os-zones.json');

if (!fs.existsSync(MANIFEST_PATH)) {
  console.error(`${RED}${BOLD}ERROR: Missing os-zones.json at ${MANIFEST_PATH}${RESET}`);
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
const ZONES = manifest.zones || {};
const DEFAULT_PROTECTED = new Set(
  manifest.defaultProtectedZones || [
    'salon',
    'salon_shell',
    'web_theme',
    'shared_platform',
    'frozen_rules',
  ]
);
const DEFAULT_ZONE_PRIORITY = {
  frozen_rules: 100,
  web_theme: 90,
  wedding: 60,
  salon_shell: 55,
  salon: 50,
  clinic: 50,
  real_estate: 50,
  shared_platform: 10,
};
const ZONE_PRIORITY = { ...DEFAULT_ZONE_PRIORITY, ...(manifest.zonePriority || {}) };
const NON_VERTICAL_ZONES = new Set(['frozen_rules', 'salon_shell', 'web_theme', 'shared_platform']);

function execGit(args, opts = {}) {
  try {
    return execFileSync('git', ['-c', 'core.quotepath=false', ...args], {
      cwd: opts.cwd || process.cwd(),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (err) {
    if (opts.allowFail) return null;
    throw err;
  }
}

function normalizeOs(raw) {
  if (!raw) return '';
  const v = String(raw).trim().toLowerCase();
  if (v === 'dental' || v === 'clinic_os') return 'clinic';
  if (v === 'broker' || v === 'channel_partner' || v === 'real_estate_os') return 'real_estate';
  if (v === 'wedding_os' || v === 'weds') return 'wedding';
  if (v === 'salon_os') return 'salon';
  return ZONES[v] && !NON_VERTICAL_ZONES.has(v) ? v : '';
}

function inferOsFromBranch() {
  const branch = (execGit(['rev-parse', '--abbrev-ref', 'HEAD'], { allowFail: true }) || '').trim();
  if (!branch || branch === 'HEAD') return '';
  const m = branch.match(/^(?:feat|fix|chore|refactor|perf|docs|test|hotfix)\/(wedding|salon|clinic|dental|real_estate|broker)[-_/.]/i)
    || branch.match(/^(wedding|salon|clinic|dental|real_estate|broker)[-_/.]/i);
  return m ? normalizeOs(m[1]) : '';
}

function globToRegex(pattern) {
  const norm = pattern.replace(/\\/g, '/').replace(/^\.\//, '');
  if (norm.endsWith('/**')) {
    const prefix = norm.slice(0, -3).replace(/[.+^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`^${prefix}(?:/.*)?$`);
  }
  let regexStr = '^';
  let i = 0;
  while (i < norm.length) {
    if (norm[i] === '*' && norm[i + 1] === '*') {
      if (norm[i + 2] === '/') {
        regexStr += '(?:.*/)?';
        i += 3;
      } else {
        regexStr += '.*';
        i += 2;
      }
    } else if (norm[i] === '*') {
      regexStr += '[^/]*';
      i += 1;
    } else {
      regexStr += norm[i].replace(/[.+^${}()|[\]\\]/g, '\\$&');
      i += 1;
    }
  }
  regexStr += '$';
  return new RegExp(regexStr);
}

const COMPILED_ZONES = Object.entries(ZONES).map(([zone, patterns]) => ({
  zone,
  priority: Number(ZONE_PRIORITY[zone] ?? 20),
  matchers: patterns.map((p) => ({ pattern: p, regex: globToRegex(p) })),
}));

function getMatchingZones(filePath) {
  const norm = filePath.replace(/\\/g, '/').replace(/^\.\//, '');
  const matched = [];
  for (const { zone, priority, matchers } of COMPILED_ZONES) {
    if (matchers.some((m) => m.regex.test(norm))) {
      matched.push({ zone, priority });
    }
  }
  matched.sort((a, b) => b.priority - a.priority);
  return matched;
}

/**
 * Resolves the single authoritative owning zone for `filePath` using `zonePriority`:
 * `frozen_rules` (100) > `web_theme` (90) > `wedding` (60) > `salon_shell` (55)
 * > `salon`/`clinic`/`real_estate` (50) > `shared_platform` (10).
 */
function resolvePrimaryZone(filePath) {
  const matches = getMatchingZones(filePath);
  return matches.length > 0 ? matches[0].zone : null;
}

function parseArgs() {
  const argv = process.argv.slice(2);
  let mode = 'working';
  let range = '';
  const classifyPaths = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--staged') mode = 'staged';
    else if (argv[i] === '--push') mode = 'push';
    else if (argv[i] === '--range') {
      mode = 'range';
      range = argv[i + 1] || '';
      i += 1;
    } else if (argv[i] === '--classify') {
      mode = 'classify';
      for (let j = i + 1; j < argv.length; j++) classifyPaths.push(argv[j]);
      break;
    }
  }
  return { mode, range, classifyPaths };
}

function collectFiles(mode, range) {
  const files = new Set();
  const addLines = (out) => {
    if (!out) return;
    for (const line of out.split(/\r?\n/)) {
      const f = line.trim();
      if (f) files.add(f);
    }
  };

  if (mode === 'staged') {
    addLines(execGit(['diff', '--cached', '--name-only', '--diff-filter=ACMRD'], { cwd: REPO_ROOT }));
  } else if (mode === 'range') {
    if (!range) {
      console.error(`${RED}ERROR: --range requires a commit range argument (e.g., origin/develop..HEAD)${RESET}`);
      process.exit(1);
    }
    addLines(execGit(['diff', '--name-only', '--diff-filter=ACMRD', range], { cwd: REPO_ROOT }));
  } else if (mode === 'push') {
    let base = (execGit(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], { cwd: REPO_ROOT, allowFail: true }) || '').trim();
    if (!base) {
      const hasOriginDevelop = execGit(['rev-parse', '--verify', 'origin/develop'], { cwd: REPO_ROOT, allowFail: true });
      base = hasOriginDevelop ? 'origin/develop' : '';
    }
    if (base) {
      addLines(execGit(['diff', '--name-only', '--diff-filter=ACMRD', `${base}..HEAD`], { cwd: REPO_ROOT, allowFail: true }) || '');
    } else {
      const hasParent = execGit(['rev-parse', '--verify', 'HEAD~1'], { cwd: REPO_ROOT, allowFail: true });
      if (hasParent) {
        addLines(execGit(['diff', '--name-only', '--diff-filter=ACMRD', 'HEAD~1..HEAD'], { cwd: REPO_ROOT, allowFail: true }) || '');
      } else {
        addLines(execGit(['show', '--pretty=format:', '--name-only', 'HEAD'], { cwd: REPO_ROOT, allowFail: true }) || '');
      }
    }
  } else {
    addLines(execGit(['diff', '--name-only'], { cwd: REPO_ROOT }));
    addLines(execGit(['diff', '--cached', '--name-only'], { cwd: REPO_ROOT }));
    addLines(execGit(['ls-files', '--others', '--exclude-standard'], { cwd: REPO_ROOT }));
  }

  return Array.from(files).sort();
}

const { mode, range, classifyPaths } = parseArgs();

if (mode === 'classify') {
  for (const targetPath of classifyPaths) {
    const primary = resolvePrimaryZone(targetPath) || '(unclassified)';
    const all = getMatchingZones(targetPath).map((m) => m.zone);
    console.log(`${targetPath} -> ${primary}${all.length > 1 ? ` (matches: ${all.join(', ')})` : ''}`);
  }
  process.exit(0);
}

const activeOs = normalizeOs(process.env.ACTIVE_OS) || inferOsFromBranch();
const explicitUnlocked = new Set(
  String(process.env.UNLOCK_ZONES || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
);

const unlockedZones = new Set(explicitUnlocked);
const usedAllShortcut = unlockedZones.has('all');
// UNLOCK_ZONES=all intentionally NEVER unlocks `frozen_rules`; explicit token required.
if (usedAllShortcut) {
  for (const z of Object.keys(ZONES)) {
    if (z !== 'frozen_rules') unlockedZones.add(z);
  }
}

const allowedZones = new Set(unlockedZones);
if (activeOs) {
  allowedZones.add(activeOs);
  if (activeOs === 'salon') {
    allowedZones.add('salon_shell');
  }
}

const ZONE_HINTS = {
  shared_platform: 'Intentionally editing shared platform? Re-run with UNLOCK_ZONES=shared_platform',
  web_theme: 'Intentionally editing frozen Wedding themes? Re-run with UNLOCK_ZONES=web_theme',
  frozen_rules: 'Intentionally editing zone-guard/rules infra? Re-run with explicit UNLOCK_ZONES=frozen_rules (UNLOCK_ZONES=all never unlocks frozen_rules).',
};

const changedFiles = collectFiles(mode, range);
const violations = [];

for (const file of changedFiles) {
  const matched = getMatchingZones(file);
  if (matched.length === 0) continue;
  const primaryZone = matched[0].zone;

  const isBlocked =
    primaryZone === 'frozen_rules'
      ? !explicitUnlocked.has('frozen_rules')
      : activeOs
        ? !allowedZones.has(primaryZone)
        : DEFAULT_PROTECTED.has(primaryZone) && !allowedZones.has(primaryZone);

  if (isBlocked) {
    violations.push({
      file,
      blockedBy: [primaryZone],
      matchedZones: matched.map((m) => m.zone),
    });
  }
}

if (violations.length > 0) {
  console.error(`\n${RED}${BOLD}══════════════════════════════════════════════════════════════════════════════${RESET}`);
  console.error(`${RED}${BOLD} ⛔ MULTI-OS ZONE ISOLATION VIOLATION (${violations.length} protected file${violations.length === 1 ? '' : 's'} touched)${RESET}`);
  console.error(`${RED}${BOLD}══════════════════════════════════════════════════════════════════════════════${RESET}`);
  console.error(`${YELLOW}Mode:${RESET} ${mode}${range ? ` (${range})` : ''} | ${YELLOW}ACTIVE_OS:${RESET} ${activeOs || '(unset — default freeze active)'} | ${YELLOW}UNLOCK_ZONES:${RESET} ${explicitUnlocked.size ? Array.from(explicitUnlocked).join(',') : '(none)'}\n`);

  const neededSet = new Set();
  for (const v of violations) {
    const pz = v.blockedBy[0];
    neededSet.add(pz);
    console.error(`  ${RED}✖ ${v.file}${RESET}`);
    console.error(`    Owning Zone:       ${BOLD}${pz}${RESET}${v.matchedZones.length > 1 ? ` (also matched: ${v.matchedZones.slice(1).join(', ')})` : ''}`);
    if (ZONE_HINTS[pz]) {
      console.error(`    Actionable Hint:   ${YELLOW}${ZONE_HINTS[pz]}${RESET}`);
    }
    console.error(`    Revert command:    ${CYAN}${mode === 'staged' ? `git restore --staged -- "${v.file}" && ` : ''}git checkout -- "${v.file}"${RESET}`);
  }

  if (usedAllShortcut && neededSet.has('frozen_rules')) {
    console.error(`\n${RED}${BOLD}Notice:${RESET} UNLOCK_ZONES=all does NOT unlock frozen_rules. Pass UNLOCK_ZONES=frozen_rules explicitly.`);
  }

  console.error(`\n${YELLOW}If this edit is explicitly human-authorized, re-run with:${RESET}`);
  console.error(`  ${BOLD}UNLOCK_ZONES=${Array.from(neededSet).join(',')} ...${RESET}\n`);
  process.exit(1);
}

console.log(`${GREEN}${BOLD}✓ Zone Isolation Check Passed${RESET} (mode=${mode}${range ? `:${range}` : ''}, checked=${changedFiles.length} file${changedFiles.length === 1 ? '' : 's'}, activeOs=${activeOs || 'default-protected'}).`);
process.exit(0);
