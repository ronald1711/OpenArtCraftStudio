import { describe, expect, it } from "vitest";
import {
  assignReferenceMentions,
  resolveReferenceMentions,
  type MentionSource,
} from "./referenceMentions";
const image = (id: string, n: number): MentionSource => ({
  id,
  kind: "image",
  description: `image ${n}`,
});
describe("reference identity and prompt serialization", () => {
  it("keeps aliases bound after reorder and does not retarget removed references", () => {
    const registry = new Map<string, string>();
    const first = assignReferenceMentions(
      [image("a", 1), image("b", 2)],
      registry,
    );
    expect(resolveReferenceMentions("Use @image1 with @image2", first)).toBe(
      "Use image 1 with image 2",
    );
    const reordered = assignReferenceMentions(
      [image("b", 1), image("a", 2)],
      registry,
    );
    expect(resolveReferenceMentions("Use @image1", reordered)).toBe(
      "Use image 2",
    );
    const replaced = assignReferenceMentions(
      [image("b", 1), image("c", 2)],
      registry,
    );
    expect(replaced[1].alias).toBe("image3");
    expect(() => resolveReferenceMentions("Use @image1", replaced)).toThrow(
      "missing",
    );
  });
  it("resolves mixed media and frames without changing unrelated @ text", () => {
    const refs = assignReferenceMentions(
      [
        { id: "v", kind: "video", description: "reference 1 (video)" },
        { id: "s", kind: "startframe", description: "the start frame" },
      ],
      new Map(),
    );
    expect(
      resolveReferenceMentions(
        "Animate @startframe like @VIDEO1; user@image1.com",
        refs,
      ),
    ).toBe("Animate the start frame like reference 1 (video); user@image1.com");
    expect(() => resolveReferenceMentions("@audio1", refs)).toThrow();
  });
});
