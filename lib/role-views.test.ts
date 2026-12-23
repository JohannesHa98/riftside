import { describe, expect, it } from "vitest";

import { defaultView, inView, isSingleRole } from "./role-views";
import { ROLES } from "./types";

describe("inView", () => {
  it("keeps support games out of the off-support view, and only those", () => {
    expect(inView("laning", "support")).toBe(false);
    for (const role of ROLES.filter((role) => role !== "support")) {
      expect(inView("laning", role)).toBe(true);
    }
  });

  it("takes a single-role view to mean that role alone", () => {
    expect(inView("mid", "mid")).toBe(true);
    expect(inView("mid", "top")).toBe(false);
    expect(inView("support", "support")).toBe(true);
    expect(inView("support", "bot")).toBe(false);
  });

  it("counts every game towards All games", () => {
    for (const role of ROLES) expect(inView("all", role)).toBe(true);
    expect(inView("all", null)).toBe(true);
  });

  it("leaves a game with no role out of every view but All games", () => {
    expect(inView("laning", null)).toBe(false);
    expect(inView("support", null)).toBe(false);
    expect(inView("jungle", null)).toBe(false);
  });
});

describe("defaultView", () => {
  it("opens a mostly-support player on support", () => {
    expect(defaultView({ support: 6, mid: 4 })).toBe("support");
  });

  it("goes by the most-played role, not support against everything else", () => {
    // Two of five on support, the rest spread out: support is their role.
    expect(defaultView({ support: 2, top: 1, mid: 1, bot: 1 })).toBe("support");
  });

  it("opens everyone else off support, a tie with another role included", () => {
    expect(defaultView({ support: 5, jungle: 5 })).toBe("laning");
    expect(defaultView({ support: 4, top: 9, mid: 2 })).toBe("laning");
    expect(defaultView({})).toBe("laning");
  });
});

describe("isSingleRole", () => {
  it("is true for the five roles and false for the groupings", () => {
    for (const role of ROLES) expect(isSingleRole(role)).toBe(true);
    expect(isSingleRole("laning")).toBe(false);
    expect(isSingleRole("all")).toBe(false);
  });
});
