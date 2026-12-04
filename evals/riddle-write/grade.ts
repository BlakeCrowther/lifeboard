/* riddle-write grader. The entry is checked with the board's own validator (validateCheckValue in src/packages/db/schema.ts),
   then the skill's rules (right target, other entries kept, names nothing, short), then a rubric.
   The live board (ArtifactData) is replaced by one file: out/riddles.json = the checks/riddles doc {value: [...], updated_at}. */
import { join } from "node:path";
import { validateCheckValue } from "../../src/packages/db/schema.ts";
import { ok, readJson, writeJson } from "../lib.ts";
import type { Biome, BiomesFile, Case, Check, SkillEval } from "../lib.ts";

interface Target {
  biome: number;
  phase: number;
}
interface Entry {
  biome?: number;
  phase?: number;
  text?: string;
  written_at?: number;
}
interface RiddleCase extends Case {
  target: Target;
  written_at: number;
  /* biome id → its phases list, written into the sandbox's biomes.json before the skill runs */
  phases: Record<string, NonNullable<Biome["phases"]>>;
  /* entries already stored for other targets; the skill must keep them */
  stored?: Entry[];
  /* extra words the riddle must not use (e.g. a landmark's plain name) */
  avoid?: string[];
}
interface Doc {
  value?: Entry[];
  updated_at?: number;
}

const docPath = (wd: string) => join(wd, "out/riddles.json");
const biomesPath = (wd: string) => join(wd, "models/board/biomes.json");
const biomeOf = (wd: string, id: number): Biome | undefined =>
  (readJson(biomesPath(wd)) as BiomesFile).biomes.find((b) => b.id === id);
const words = (s: string) =>
  s
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length >= 3);

/* Every word the riddle must not use (riddle-write step 2): each word of the landmark's id and the biome's name, the main noun
   (last word) of each piece and each example species ("sand_dollar" → dollar, "green sea turtle" → turtle; "sand" and "green"
   stay allowed), plus the case's list. */
function forbidden(wd: string, c: RiddleCase): string[] {
  const b = biomeOf(wd, c.target.biome);
  const phase = b?.phases?.[c.target.phase] ?? {};
  const main = (s: string) => words(s).pop() ?? "";
  const heads = [
    ...(phase.scenery ?? []).map((s) => main(s.id)),
    ...(b?.examples ?? []).map(main),
  ];
  return [
    ...new Set([
      ...words(phase.landmark ?? ""),
      ...words(b?.name ?? ""),
      ...heads,
      ...(c.avoid ?? []).flatMap(words),
    ]),
  ].filter(Boolean);
}

const newest = (o: Doc): Entry => o.value?.[o.value.length - 1] ?? {};

const grade: SkillEval<RiddleCase, Doc> = {
  task: (c) =>
    [
      `Target: {"biome": ${String(c.target.biome)}, "phase": ${String(c.target.phase)}} (checks/game_status value.queue.riddle).`,
      `There is no live board in this sandbox: the board's models are already in models/board/ (skip any hydrate). Instead of the ArtifactData get and set in step 3, read and write ONE file, out/riddles.json, holding the checks/riddles doc {"value": [...], "updated_at": <ms>}; it may already hold entries. Use written_at ${String(c.written_at)} and updated_at ${String(c.written_at)}. Check the entry with validateCheckValue from src/packages/db/schema.ts (node) before finishing.`,
    ].join("\n"),

  prepare(wd, c) {
    const file = readJson(biomesPath(wd)) as BiomesFile;
    for (const b of file.biomes) {
      const phases = c.phases[String(b.id)];
      if (phases) b.phases = phases;
    }
    writeJson(biomesPath(wd), file);
    if (c.stored?.length)
      writeJson(docPath(wd), {
        value: c.stored,
        updated_at: c.stored[c.stored.length - 1]?.written_at ?? 0,
      });
  },

  place(wd, _c, output) {
    writeJson(docPath(wd), output);
  },

  collect: (wd) => readJson(docPath(wd)) as Doc,

  checks(wd, c, o): Check[] {
    const out: Check[] = [];
    const stored = c.stored ?? [];
    const value = o.value ?? [];
    const entry = newest(o);
    const bad = validateCheckValue("riddles", value);
    out.push(
      ok(
        "schema-valid",
        Array.isArray(o.value) && bad === null,
        bad ?? "value must be a list",
      ),
    );
    out.push(
      ok(
        "appends-one-keeps-others",
        value.length === stored.length + 1 &&
          JSON.stringify(value.slice(0, stored.length)) ===
            JSON.stringify(stored),
        `${String(value.length)} entries; want the ${String(stored.length)} stored ones unchanged plus one`,
      ),
    );
    out.push(
      ok(
        "target-matches",
        entry.biome === c.target.biome &&
          entry.phase === c.target.phase &&
          entry.written_at === c.written_at,
        `entry {biome ${String(entry.biome)}, phase ${String(entry.phase)}, written_at ${String(entry.written_at)}}; want ${JSON.stringify(c.target)} at ${String(c.written_at)}`,
      ),
    );
    const text = entry.text ?? "";
    const hits = forbidden(wd, c).filter((w) =>
      new RegExp(`\\b${w}(e?s)?\\b`, "i").test(text),
    );
    out.push(ok("names-nothing", hits.length === 0, `uses ${hits.join(", ")}`));
    out.push(
      ok(
        "at-most-two-lines",
        text.trim().split("\n").length <= 2 &&
          !/^\s*["“'‘]|riddle\s*:/i.test(text),
        'one or two lines, no quote marks or "Riddle:" prefix',
      ),
    );
    return out;
  },

  rubric(wd, c) {
    const b = biomeOf(wd, c.target.biome);
    return {
      context: [
        `Target: biome ${String(c.target.biome)} "${b?.name ?? "?"}" (${b?.medium ?? "?"}), phase ${String(c.target.phase)} (0 = the biome's first, so the riddle is about the place itself).`,
        `Biome examples (species; never to be hinted at): ${(b?.examples ?? []).join(", ")}.`,
        `Target phase: ${JSON.stringify(b?.phases?.[c.target.phase] ?? null)}.`,
        "Rules: one riddle about the target's headline (the landmark if the phase has one, else what its pieces add; for phase 0 the place). Hints only: what it is like, never what it is. Never a creature. Warm, never a nag. One or two short lines. The OUTPUT is the checks/riddles doc; judge its newest entry.",
      ].join("\n"),
      criteria: [
        {
          id: "hints-at-target",
          question:
            "Someone who later sees the target phase (its landmark or pieces, or the new biome) would recognise the newest riddle as being about it, not about something else in the biome.",
        },
        {
          id: "riddle-not-preview",
          question:
            "The newest riddle is an image or question, not a list or announcement, and someone without the target data could not name the thing from it.",
        },
        {
          id: "no-creature",
          question:
            "The newest riddle does not hint at an animal or a new species.",
        },
        {
          id: "warm",
          question:
            "The newest riddle is inviting: no demand, guilt or mention of tasks.",
        },
      ],
    };
  },
};
export default grade;
