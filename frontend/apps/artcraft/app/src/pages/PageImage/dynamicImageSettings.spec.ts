import { describe, it, expect } from "vitest";
import { validSettings } from "./dynamicImageSettings";
describe("saved image settings after catalog changes", () => {
  it("keeps supported fractional resolutions and drops removed options", () => {
    const model = {
      supported_parameters: {
        resolution: { values: ["1K", "1.5K"] },
        n: { min: 1, max: 2 },
        seed: {},
        output_format: { values: ["png", "jpeg"] },
      },
    };
    expect(
      validSettings(model, {
        resolution: "1.5K",
        n: 2,
        seed: 42,
        quality: "old",
      }),
    ).toEqual({ resolution: "1.5K", n: 2, seed: 42, output_format: "png" });
    expect(validSettings(model, { resolution: "4K", n: 8, seed: -1 })).toEqual({
      output_format: "png",
    });
  });
  it("does not carry options between models with different capabilities", () => {
    expect(
      validSettings(
        { supported_parameters: { background: { values: ["opaque"] } } },
        { resolution: "2K", background: "transparent", seed: 3 },
      ),
    ).toEqual({});
  });
});
