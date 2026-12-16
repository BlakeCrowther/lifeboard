/* Synthetic board for the UI smoke check. Made-up data only; never copy mockdata.js here. */
import type { FakeData } from "../../src/packages/db/fake.ts";

export const board: FakeData = {
  tasks: {
    t1: {
      title: "Water the plants",
      status: "open",
      category: "home",
      sort_order: 1,
      created_at: 1,
    },
    t3: {
      title: "Back-dated on purpose",
      status: "open",
      category: "home",
      due_date: "2020-01-01",
      sort_order: 3,
      created_at: Date.now(),
    },
    t2: {
      title: "Call the dentist",
      status: "done",
      completed_at: 2,
      sort_order: 2,
      created_at: 1,
    },
  },
  habits: {
    h1: { name: "Read", cadence: "week", target_per_week: 3, sort_order: 1 },
  },
  habit_sessions: {},
  memory_notes: {
    m1: {
      store: "account",
      path: "/preferences.md",
      title: "Preferences",
      body: "- Short answers first\n- Metric units\n- Coffee: black\n\nSee [[profile]].",
      kind: "memory",
      synced_at: Date.now() - 36e5,
    },
    m2: {
      store: "account",
      path: "/profile.md",
      title: "Profile",
      body: "Lives in Harbor Point. Links: [[preferences]], [[cooking]].",
      kind: "memory",
      synced_at: Date.now() - 36e5,
    },
    m3: {
      store: "account",
      path: "/topics/cooking.md",
      title: "Cooking",
      body: "- Coffee: oat milk latte\n- Likes one-pot dinners",
      kind: "casual",
      synced_at: Date.now() - 36e5,
    },
    m4: {
      store: "account",
      path: "/areas/health.md",
      title: "Health",
      body: null,
      kind: "memory",
      links: ["/profile.md"],
      synced_at: Date.now() - 36e5,
    },
    m5: {
      store: "project:Board",
      path: "/how-we-work.md",
      title: "How we work",
      body: "Prototype first. Run the checks before saying done.",
      kind: "memory",
      synced_at: Date.now() - 9 * 864e5,
    },
  },
  memory_suggestions: {
    ms1: {
      store: "account",
      path: "/preferences.md",
      kind: "cleanup",
      request: "Keep one coffee order",
      detail: {
        type: "contradiction",
        paths: ["/preferences.md", "/topics/cooking.md"],
        lines: ["Coffee: black", "Coffee: oat milk latte"],
        why: "Preferences and Cooking disagree.",
      },
      status: "open",
      created_at: 1,
    },
  },
  groceries: { g1: { name: "Apples", checked: false, sort_order: 1 } },
  goals: { o1: { title: "Run a 10k", year: 2026, status: "active" } },
  checks: {
    profile: {
      value: {
        name: "Sam",
        place: "Harbor Point",
        pets: [{ name: "Biscuit", kind: "dog" }],
      },
    },
  },
};
