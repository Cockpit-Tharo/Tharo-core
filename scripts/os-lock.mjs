#!/usr/bin/env node
/**
 * OS Kernel-Level Read-Only Lock (`scripts/os-lock.mjs`)
 * Removes write bits (`chmod a-w`) on non-active vertical files & frozen_rules
 * while keeping read bits intact so AI agents can inspect Salon OS for UI/UX
 * inspiration while writes fail at the OS kernel level with EACCES.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const RED = '\x1b[31m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';

const REPO_ROOT = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const MANIFEST_PATH = path.join(REPO_ROOT, 'os-zones.json');

if (!fs.existsSync(MANIFEST_PATH)) {
  console.error(`${RED}${BOLD}ERROR: Missing os-zones.json at ${MANIFEST_PATH}${RESET}`);
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
const ZONES = manifest.zones || {};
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
const SKIP_DIRS = new Set(['.git', 'node_modules', '.next', 'dist', 'build']);
const VALID_ACTIVE_OS = new Set(['wedding', 'salon', 'clinic', 'real_estate']);

function walkDir(dirAbs, out) {
  let entries;
  try {
    entries = fs.readdirSync(dirAbs, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dirAbs, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      walkDir(full, out);
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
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
  matchers: patterns.map(globToRegex),
}));

/**
 * Resolves a file path to its single highest-priority owning zone so overlapping
 * globs (e.g. `core/pipo/wedding/**` vs `core/**`, `weds/themes/**` vs `weds/**`)
 * always map deterministically without leaking lock exemptions across zones.
 */
function resolvePrimaryZone(relPath) {
  let winner = null;
  let bestPriority = -Infinity;
  for (const entry of COMPILED_ZONES) {
    if (!entry.matchers.some((rx) => rx.test(relPath))) continue;
    if (entry.priority > bestPriority) {
      bestPriority = entry.priority;
      winner = entry.zone;
    }
  }
  return winner;
}

function collectZoneFiles() {
  const allFiles = [];
  walkDir(REPO_ROOT, allFiles);

  const byZone = {};
  for (const zone of Object.keys(ZONES)) {
    byZone[zone] = [];
  }
  for (const abs of allFiles) {
    const rel = path.relative(REPO_ROOT, abs).replace(/\\/g, '/');
    const owner = resolvePrimaryZone(rel);
    if (owner) byZone[owner].push(abs);
  }
  return byZone;
}

const args = process.argv.slice(2).filter((a) => a !== '--');
const command = (args[0] || '').toLowerCase();
const rawTarget = (args[1] || '').toLowerCase();

if (!['lock', 'unlock', 'status'].includes(command)) {
  console.log(`Usage:
  node scripts/os-lock.mjs lock <wedding|salon|clinic|real_estate>
  node scripts/os-lock.mjs unlock
  node scripts/os-lock.mjs status`);
  process.exit(1);
}

const byZone = collectZoneFiles();

if (command === 'status') {
  for (const [zone, files] of Object.entries(byZone)) {
    let ro = 0;
    let rw = 0;
    for (const f of files) {
      const mode = fs.statSync(f).mode;
      if ((mode & 0o200) === 0) ro += 1;
      else rw += 1;
    }
    console.log(`${BOLD}${zone.padEnd(16)}${RESET} total=${files.length}  read-only=${ro}  writable=${rw}`);
  }
  process.exit(0);
}

if (command === 'unlock') {
  const unique = new Set(Object.values(byZone).flat());
  let restored = 0;
  for (const f of unique) {
    const st = fs.statSync(f);
    if ((st.mode & 0o200) === 0) {
      fs.chmodSync(f, st.mode | 0o200);
      restored += 1;
    }
  }
  console.log(`${GREEN}${BOLD}✓ OS Unlock Complete:${RESET} restored write permissions on ${restored} file(s) across ${unique.size} tracked zone files.`);
  process.exit(0);
}

if (!VALID_ACTIVE_OS.has(rawTarget)) {
  console.error(`${RED}${BOLD}ERROR: Invalid active OS '${rawTarget}'. Expected one of: ${Array.from(VALID_ACTIVE_OS).join(', ')}${RESET}`);
  process.exit(1);
}

// Writable set = strictly the chosen active OS (+ salon_shell ONLY when active is salon)
const writableFiles = new Set(byZone[rawTarget] || []);
if (rawTarget === 'salon') {
  for (const f of byZone.salon_shell || []) writableFiles.add(f);
}

const lockTargets = new Set();
for (const [zone, files] of Object.entries(byZone)) {
  if (zone === rawTarget) continue;
  if (rawTarget === 'salon' && zone === 'salon_shell') continue;
  for (const f of files) {
    if (!writableFiles.has(f)) lockTargets.add(f);
  }
}

let lockedCount = 0;
for (const f of lockTargets) {
  const st = fs.statSync(f);
  const nextMode = st.mode & ~0o222;
  if (st.mode !== nextMode) {
    fs.chmodSync(f, nextMode);
  }
  lockedCount += 1;
}

// Ensure active OS files remain user-writable
let unlockedCount = 0;
for (const f of writableFiles) {
  const st = fs.statSync(f);
  if ((st.mode & 0o200) === 0) {
    fs.chmodSync(f, st.mode | 0o200);
    unlockedCount += 1;
  }
}

console.log(`${GREEN}${BOLD}✓ OS Kernel Read-Only Lock Active for ACTIVE_OS=${rawTarget}:${RESET}`);
console.log(`  Locked (read-only a-w): ${lockedCount} file(s) across protected zones, web_theme, shared_platform & frozen_rules`);
console.log(`  Writable (${rawTarget}): ${writableFiles.size} file(s)${unlockedCount ? ` (${unlockedCount} restored u+w)` : ''}`);
console.log(`${YELLOW}Note:${RESET} Run 'npm run os:unlock' before 'git pull', 'git checkout', or authorized multi-zone edits.`);
