import { describe, expect, it } from "vitest";
import { modelStock, readBiomes, readRoster } from "../scene-rules.ts";

/* two biomes: the lagoon lists a landmark in phase 2 and a field in phase 4; the steppe's first phase lists a scatter */
const biomes = readBiomes({
  biomes: [
    {
      id: 0,
      name: "Lagoon",
      medium: "water",
      neglect: { blight: "algae_mat" },
      phases: [
        { scenery: [{ id: "eelgrass", mode: "field", count: [10, 40] }] },
        { scenery: [] },
        { landmark: "old_buoy", scenery: [] },
        { scenery: [] },
        { scenery: [{ id: "shell_bed", mode: "field" }] },
      ],
    },
    {
      id: 1,
      name: "Steppe",
      medium: "land",
      phases: [{ scenery: [{ id: "sage_tuft", mode: "scatter", count: 6 }] }],
    },
  ],
});
const roster = readRoster({
  models: [
    {
      id: "pipefish",
      js: "a.js",
      kind: "creature",
      biome: 0,
      rarity: "common",
    },
    { id: "sea_hare", js: "b.js", kind: "creature", biome: null },
    { id: "hare", js: "c.js", kind: "creature", biome: 1, rarity: "rare" },
    { id: "eelgrass", js: "d.js", kind: "scenery" },
  ],
});

describe("modelStock (the board's queue, SPEC.md Daily routine)", () => {
  it("lists the biome's own pool by exact id: water biomes also take creatures listed for no biome", () => {
    expect(modelStock(roster, biomes, 0, 0).pool).toEqual([
      { id: "pipefish", rarity: "common" },
      { id: "sea_hare", rarity: null },
    ]);
    expect(modelStock(roster, biomes, 1, 0).pool).toEqual([
      { id: "hare", rarity: "rare" },
    ]);
    expect(modelStock(roster, biomes, 2, 0).pool).toEqual([]);
  });

  it("wants the scenery of the current and next phase, and the blight prop, that the roster lacks", () => {
    expect(modelStock(roster, biomes, 0, 0).scenery).toEqual([
      { id: "algae_mat", biome: 0, phase: null },
    ]);
    expect(modelStock(roster, biomes, 0, 1).scenery).toEqual([
      { id: "old_buoy", biome: 0, phase: 2 },
      { id: "algae_mat", biome: 0, phase: null },
    ]);
  });

  it("looks into the next biome's first phase from the final phase, and says which biomes biomes.json has", () => {
    const last = modelStock(roster, biomes, 0, 4);
    expect(
      last.scenery.map((piece) => [piece.id, piece.biome, piece.phase]),
    ).toEqual([
      ["shell_bed", 0, 4],
      ["sage_tuft", 1, 0],
      ["algae_mat", 0, null],
    ]);
    expect(last.biomes).toEqual([0, 1]);
    expect(modelStock(roster, null, 0, 0)).toEqual({
      biomes: null,
      pool: [
        { id: "pipefish", rarity: "common" },
        { id: "sea_hare", rarity: null },
      ],
      scenery: [],
    });
  });
});
