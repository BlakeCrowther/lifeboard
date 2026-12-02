/* models/shared/tools/check_biome.py on the starter biome and planted faults, in a sandbox shaped like the repo (the checker
   finds its files relative to itself). */
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';

type Json = Record<string, unknown>;
interface Phase { size: number; landmark?: string; scenery: Json[] }
interface Biome extends Json { phases?: Phase[]; scenery?: Json[]; space?: number }

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const sandbox = mkdtempSync(join(tmpdir(), 'check-biome-'));
for (const rel of ['models/shared/tools/check_biome.py', 'models/shared/tools/model_files.py', 'src/packages/ecosystem/lib/frames.ts', 'src/packages/ecosystem/lib/phases.ts']) {
  mkdirSync(dirname(join(sandbox, rel)), { recursive: true });
  cpSync(join(REPO, rel), join(sandbox, rel));
}
mkdirSync(join(sandbox, 'models/board'), { recursive: true });
cpSync(join(REPO, 'models/starter/roster.json'), join(sandbox, 'models/board/roster.json'));
const starter = JSON.parse(readFileSync(join(REPO, 'models/starter/biomes.json'), 'utf8')) as { biomes: Biome[] };
afterAll(() => { rmSync(sandbox, { recursive: true, force: true }); });

/** check_biome.py's verdict and output for the starter with `change` applied to its first biome */
function check(change: (biome: Biome) => void): { pass: boolean; out: string } {
  const file = structuredClone(starter);
  const first = file.biomes[0];
  if (first) change(first);
  writeFileSync(join(sandbox, 'models/board/biomes.json'), JSON.stringify(file));
  const run = spawnSync('python3', ['-I', join(sandbox, 'models/shared/tools/check_biome.py')], { encoding: 'utf8' });
  return { pass: run.status === 0, out: run.stdout + run.stderr };
}
const phase = (biome: Biome, n: number): Phase => {
  const found = biome.phases?.[n];
  if (!found) throw new Error(`starter biome has no phase ${String(n)}`);
  return found;
};

describe('check_biome.py', () => {
  it('passes the starter, and an older board file with a flat scenery list', () => {
    expect(check(() => undefined)).toMatchObject({ pass: true });
    const flat = check((biome) => {
      delete biome.phases;
      delete biome.space;
      biome.scenery = [
        { id: 'sand_dollar', count: 6, spread: 'scatter', scale: [1.5, 2], phase: 0 },
        { id: 'eelgrass_tuft', count: 5, spread: 'cluster', scale: [0.8, 1.05], phase: 0, pass_through: true },
        { id: 'turtle_grass_blades', count: 12, spread: 'scatter', scale: [0.9, 1.25], phases: [1, 3], pass_through: true },
        { id: 'eelgrass_tuft', count: 8, spread: 'back', scale: [1.5, 1.9], phases: [3, 4], landmark: true, pass_through: true },
      ];
    });
    expect(flat.out).not.toContain('FAIL');
    expect(flat.pass).toBe(true);
  });
  it.each<[string, (biome: Biome) => void, string]>([
    ['two landmarks in a phase', (biome) => { phase(biome, 2).landmark = 'eelgrass_tuft'; }, '2 landmarks'],
    ['a phase smaller than the one before', (biome) => { phase(biome, 3).size = 1.1; }, 'smaller than the phase before'],
    ['an unknown fill mode', (biome) => { phase(biome, 1).scenery = [{ id: 'sand_dollar', mode: 'drift', count: 3, scale: [1, 1.2] }]; }, "mode 'drift'"],
    ['both formats at once', (biome) => { biome.scenery = [{ id: 'sand_dollar', count: 2, spread: 'scatter', phase: 0 }]; }, 'not both'],
    ['a phase 0 bare at its start', (biome) => { phase(biome, 0).scenery = [{ id: 'turtle_grass_blades', mode: 'field', count: [0, 18], scale: [0.3, 0.9] }]; }, 'phase 0 needs'],
  ])('fails %s', (_name, change, message) => {
    const result = check(change);
    expect(result.out).toContain(message);
    expect(result.pass).toBe(false);
  });
});
