import { describe, expect, it } from "vitest";
import { placementPhase, sceneryPlan } from "../../ecosystem/scene-rules.ts";
import { sceneryByPhase } from "../index.ts";

describe("sceneryByPhase: what each phase of a biome adds, for the Collection", () => {
  it("reads the per-phase shape: props by phase, a landmark field or a landmark-mode piece", () => {
    const phases = sceneryByPhase({
      phases: [
        {
          size: 6,
          scenery: [
            { id: "sand_dollar", mode: "scatter" },
            { id: "eelgrass_tuft", mode: "cluster" },
          ],
        },
        {
          size: 8,
          landmark: "brain_coral",
          scenery: [{ id: "sand_dollar", mode: "field" }],
        },
        { size: 10, scenery: [{ id: "kelp_arch", mode: "landmark" }] },
      ],
    });
    expect(phases).toEqual([
      { props: ["sand_dollar", "eelgrass_tuft"], landmarks: [] },
      { props: ["sand_dollar"], landmarks: ["brain_coral"] },
      { props: [], landmarks: ["kelp_arch"] },
    ]);
  });

  it("reads the flat shape: copies spread over its phase range, and a landmark piece's last copy is its phase's landmark", () => {
    const phases = sceneryByPhase({
      scenery: [
        { id: "sand_dollar", phase: 0 },
        { id: "turtle_grass", phases: [1, 3], count: 3 },
        { id: "eelgrass_tuft", phases: [2, 4], landmark: true },
        { id: "kelp_arch", phases: [1, 3], count: 2, landmark: true },
        { id: "pebble" },
      ],
    });
    expect(phases.map((phase) => phase.props)).toEqual([
      ["sand_dollar", "pebble"],
      ["turtle_grass", "kelp_arch"],
      ["turtle_grass"],
      ["turtle_grass"],
    ]);
    expect(phases.map((phase) => phase.landmarks)).toEqual([
      [],
      [],
      ["eelgrass_tuft", "kelp_arch"],
      [],
    ]);
  });

  it("lists what the Ecosystem places, phase by phase, in both shapes", () => {
    const biomes: Record<string, unknown>[] = [
      {
        scenery: [
          { id: "a", phase: 1 },
          { id: "b", phases: [0, 4], count: 4, landmark: true },
          { id: "c", phases: [2, 3], count: 5 },
          { id: "d", phases: [3, 3], phase: 0 },
        ],
      },
      { phases: [], scenery: [{ id: "a", phase: 2, landmark: true }] },
      {
        phases: [
          { scenery: [{ id: "a", mode: "field", count: [4, 20] }] },
          {
            landmark: "b",
            scenery: [
              { id: "c", mode: "landmark" },
              { id: "a", mode: "scatter" },
            ],
          },
        ],
      },
    ];
    for (const biome of biomes) {
      const placed: { props: string[]; landmarks: string[] }[] = [];
      for (const entry of sceneryPlan(biome)?.entries ?? []) {
        const count = entry.count[1];
        for (let copy = 0; copy < count; copy++) {
          const phase = placementPhase(entry.phases, copy, count);
          while (placed.length <= phase)
            placed.push({ props: [], landmarks: [] });
          const list =
            entry.mode === "landmark" ||
            (entry.lastIsLandmark && copy === count - 1)
              ? placed[phase]?.landmarks
              : placed[phase]?.props;
          if (list && !list.includes(entry.id)) list.push(entry.id);
        }
      }
      const listed = sceneryByPhase(biome);
      const sorted = (phases: { props: string[]; landmarks: string[] }[]) =>
        phases.map((phase) => ({
          props: [...phase.props].sort(),
          landmarks: [...phase.landmarks].sort(),
        }));
      expect(sorted(listed).slice(0, placed.length)).toEqual(sorted(placed));
      expect(
        listed
          .slice(placed.length)
          .every((phase) => !phase.props.length && !phase.landmarks.length),
      ).toBe(true);
    }
  });

  it("lists nothing for a biome without scenery", () => {
    expect(sceneryByPhase({ name: "Open water" })).toEqual([]);
  });
});
