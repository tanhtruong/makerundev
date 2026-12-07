import { describe, expect, it } from "vitest";

import { withRoute } from "@/features/map/utils/map-style";

type Feature = { properties: { mark?: string }; geometry: { type: string; coordinates: unknown } };

describe("the map's route", () => {
  it("marks the start at the route's first point and the finish at its last", () => {
    const style = withRoute(
      { version: 8, sources: {}, layers: [] },
      [
        { latitude_deg: 55.6761, longitude_deg: 12.5683 },
        { latitude_deg: 55.68, longitude_deg: 12.57 },
        { latitude_deg: 55.69, longitude_deg: 12.59 },
      ],
      { line: "#000", casing: "#fff", background: "#fff" },
    );

    const { features } = (style.sources.route as unknown as { data: { features: Feature[] } }).data;
    const marks = features.flatMap((feature) =>
      feature.geometry.type === "Point" ? [[feature.properties.mark, feature.geometry.coordinates]] : [],
    );

    expect(marks).toEqual([
      ["start", [12.5683, 55.6761]],
      ["finish", [12.59, 55.69]],
    ]);
  });
});
