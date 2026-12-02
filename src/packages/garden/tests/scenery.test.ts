import { describe, expect, it } from 'vitest';
import { sceneryByPhase } from '../index.ts';

describe('sceneryByPhase: what each phase of a biome adds, for the Collection', () => {
  it('reads the per-phase shape: props by phase, a landmark field or a landmark-mode piece', () => {
    const phases = sceneryByPhase({
      phases: [
        { size: 6, scenery: [{ id: 'sand_dollar', mode: 'scatter' }, { id: 'eelgrass_tuft', mode: 'cluster' }] },
        { size: 8, landmark: 'brain_coral', scenery: [{ id: 'sand_dollar', mode: 'field' }] },
        { size: 10, scenery: [{ id: 'kelp_arch', mode: 'landmark' }] },
      ],
    });
    expect(phases).toEqual([
      { props: ['sand_dollar', 'eelgrass_tuft'], landmarks: [] },
      { props: ['sand_dollar'], landmarks: ['brain_coral'] },
      { props: [], landmarks: ['kelp_arch'] },
    ]);
  });

  it('reads the flat shape: a piece arrives in its phase or the first of its span, and its landmark lands in the last', () => {
    const phases = sceneryByPhase({
      scenery: [
        { id: 'sand_dollar', phase: 0 },
        { id: 'turtle_grass', phases: [1, 3] },
        { id: 'eelgrass_tuft', phases: [2, 4], landmark: true },
        { id: 'pebble' },
      ],
    });
    expect(phases.map((phase) => phase.props)).toEqual([['sand_dollar', 'pebble'], ['turtle_grass'], ['eelgrass_tuft'], [], []]);
    expect(phases.map((phase) => phase.landmarks)).toEqual([[], [], [], [], ['eelgrass_tuft']]);
  });

  it('lists nothing for a biome without scenery', () => {
    expect(sceneryByPhase({ name: 'Open water' })).toEqual([]);
  });
});
