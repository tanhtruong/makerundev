import { expect, it } from "vitest";

import { shownForm } from "@/features/training-load/utils/form";

it("shows form as the shown fitness minus the shown fatigue", () => {
  expect(shownForm({ fitness: 58.4, fatigue: 67.6 })).toBe("-10");
  expect(shownForm({ fitness: 58.5, fatigue: 43.5 })).toBe("+14");
});
