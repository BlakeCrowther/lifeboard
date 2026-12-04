import { describe, expect, it } from "vitest";
import { dayTide, residentFates, type ResidentDay } from "../../game/index.ts";
import { residentListHTML } from "../index.ts";

describe("residentListHTML: a biome's residents in the Collection", () => {
  const day = (n: number): string => `2026-11-${String(n).padStart(2, "0")}`;
  /* four finished days under half a ring, then today: the resident leaves at the close of the 4th */
  const leftOn = (hardMode: boolean) => {
    const days: ResidentDay[] = [1, 2, 3, 4, 5].map((n) => ({
      date: day(n),
      tide: dayTide(4, 1),
      biome: 0,
      hardMode,
    }));
    return residentListHTML(
      residentFates(
        [
          {
            id: "a",
            species: "crab",
            biome: 0,
            arrived: day(1),
            names: [{ name: "Pip", date: day(1) }],
          },
        ],
        days,
      ).list,
    );
  };

  it("greys a resident that died, with its memorial and the day it died", () => {
    const html = leftOn(true);
    expect(html).toContain("rc-t gone");
    expect(html).toContain('aria-label="Memorial: an empty shell"');
    expect(html).toMatch(/Pip, Crab: Died Nov 4\. Open its card\./);
  });

  it("greys one that moved on, without a memorial", () => {
    const html = leftOn(false);
    expect(html).toContain("rc-t gone");
    expect(html).not.toContain("Memorial");
    expect(html).toMatch(/Pip, Crab: Moved on Nov 4\. Open its card\./);
  });
});
