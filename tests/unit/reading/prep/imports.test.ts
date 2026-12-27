/**
 * Static checks on every file under src/reading/prep/ (docs/techniques/11 rev 4 §4.5 fault 1, §6 rules 10 and 13):
 *   - nothing imports the Node astrology layers (`area/houseLayers`, `area/career`, `dasha/dashaAssessment`,
 *     `self/sub/promise`, `dasha/retrogradeRules`): a board slice holds engine rows only;
 *   - nothing imports the v2 build (`self/v2/build`): each supplier is called directly.
 * Direct imports only: the sub-techniques runner the chart job calls reads `self/sub/promise` itself, as the plan's
 * §4.9 supplier table says (docs/TODOS.md, filed by the phase 2 build).
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '../../../../src/reading/prep');

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : e.name.endsWith('.ts') ? [path.join(dir, e.name)] : []));
}

/** the module specifiers a file imports (static, dynamic and re-exports), comments removed */
function importsOf(file: string): string[] {
  const code = fs
    .readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
  return [...code.matchAll(/from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1] ?? m[2]!);
}

const ALL = files(ROOT);

describe('src/reading/prep imports', () => {
  it('finds the files (the walk is not empty)', () => {
    expect(ALL.map((f) => path.relative(ROOT, f).split(path.sep).join('/'))).toEqual(expect.arrayContaining(['queue.ts', 'store.ts', 'processors/chart.ts', 'processors/board.ts']));
  });

  it('imports nothing from the Node astrology layers', () => {
    const banned = ['area/houseLayers', 'area/career', 'dasha/dashaAssessment', 'self/sub/promise', 'dasha/retrogradeRules'];
    const hits = ALL.flatMap((f) => importsOf(f).filter((i) => banned.some((b) => i.includes(b))).map((i) => `${path.basename(f)}: ${i}`));
    expect(hits).toEqual([]);
  });

  it('never imports the v2 build (rule 13)', () => {
    const hits = ALL.flatMap((f) => importsOf(f).filter((i) => i.includes('self/v2/build')).map((i) => `${path.basename(f)}: ${i}`));
    expect(hits).toEqual([]);
  });
});
