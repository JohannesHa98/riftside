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
    expect(defaultView(6, 4)).toBe("support");
  });

  it("opens everyone else, an even split included, off support", () => {
    expect(defaultView(5, 5)).toBe("laning");
    expect(defaultView(0, 0)).toBe("laning");
    expect(defaultView(1, 9)).toBe("laning");
  });
});

describe("isSingleRole", () => {
  it("is true for the five roles and false for the groupings", () => {
    for (const role of ROLES) expect(isSingleRole(role)).toBe(true);
    expect(isSingleRole("laning")).toBe(false);
    expect(isSingleRole("all")).toBe(false);
  });
});
