import { describe, expect, it } from "vitest";
import { ENVELOPE_PREFIX, envelopeText, isEnvelope, previewText, wrapEnvelope } from "@/lib/solf-envelope";

describe("postal envelope messages", () => {
  it("marks an envelope with the ::ENVELOPE:: prefix and reads the letter back", () => {
    const body = wrapEnvelope("  هلا والله  ");
    expect(body).toBe("::ENVELOPE::هلا والله");
    expect(isEnvelope(body)).toBe(true);
    expect(envelopeText(body)).toBe("هلا والله");
  });

  it("never exposes the letter body in a reply preview", () => {
    const letter = "هذه رسالة خاصة للتجربة فقط";
    expect(previewText(wrapEnvelope(letter))).not.toContain(letter);
    expect(envelopeText(wrapEnvelope(letter))).toBe(letter);
  });

  it("keeps an envelope within the 1000-character message limit", () => {
    expect(wrapEnvelope("ا".repeat(2000))).toHaveLength(1000);
  });

  it("leaves ordinary messages alone and hides the letter in previews", () => {
    expect(isEnvelope("هلا")).toBe(false);
    expect(previewText("هلا")).toBe("هلا");
    expect(previewText(`${ENVELOPE_PREFIX}سر`)).toBe("✉️ ظرف بريدي");
  });
});
