import { describe, expect, it } from "vitest";
import { sanitizeVideoSettings } from "./DynamicVideoModels";
describe("video model preferences", () => {
  it("preserves numeric duration and explicit audio off while discarding obsolete capabilities", () => {
    const model = {
      id: "test/video",
      name: "Test",
      output_modalities: [
        {
          type: "video",
          supported_parameters: {
            duration: { type: "enum", values: [4, 8] },
            generate_audio: { type: "boolean" },
            seed: { type: "integer" },
          },
        },
      ],
    };
    expect(
      sanitizeVideoSettings(model, {
        duration: 4,
        generate_audio: false,
        seed: 42,
        resolution: "4K",
      }),
    ).toEqual({ duration: 4, generate_audio: false, seed: 42 });
    expect(
      sanitizeVideoSettings(model, {
        duration: "4",
        seed: -1,
        generate_audio: "false",
      }),
    ).toEqual({});
  });
});
