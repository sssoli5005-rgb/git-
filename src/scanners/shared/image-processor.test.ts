import { describe, expect, it } from "vitest";
import { getMimeType, preprocessImage } from "./image-processor";

function createTestFile(bytes: Uint8Array, name: string, type: string): File {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const file = new File([buffer], name, { type });
  Object.defineProperty(file, "arrayBuffer", {
    value: async () => buffer.slice(0),
  });
  return file;
}

describe("scanner image processor", () => {
  it("encodes image bytes as base64 and preserves the declared MIME type", async () => {
    const file = createTestFile(new Uint8Array([0, 1, 2, 255]), "artifact.png", "image/png");

    await expect(preprocessImage(file)).resolves.toBe("AAEC/w==");
    expect(getMimeType(file)).toBe("image/png");
  });

  it("uses the JPEG MIME type when the file does not declare one", () => {
    const file = new File(["image"], "artifact", { type: "" });

    expect(getMimeType(file)).toBe("image/jpeg");
  });

  it("rejects empty image files", async () => {
    const file = createTestFile(new Uint8Array(), "empty.png", "image/png");

    await expect(preprocessImage(file)).rejects.toThrow("Image file is empty.");
  });

  it("encodes larger files across base64-safe chunk boundaries", async () => {
    const bytes = Uint8Array.from({ length: 100_001 }, (_, index) => index % 256);
    const file = createTestFile(bytes, "large-image.png", "image/png");

    await expect(preprocessImage(file)).resolves.toBe(
      btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join("")),
    );
  });
});
