import { describe, expect, it } from "vitest";
import { deflateSync } from "node:zlib";
import {
  compressImageForAI,
  MAX_IMAGE_OUTPUT_BYTES,
  MAX_IMAGE_DIMENSION,
  readImageDimensions,
} from "./worker-image-processing.js";

const onePixelPng = Uint8Array.from(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j0ioAAAAASUVORK5CYII=",
    "base64",
  ),
);

function crc32(bytes: Buffer) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer) {
  const typeBytes = Buffer.from(type);
  const body = Buffer.concat([typeBytes, data]);
  const header = Buffer.alloc(4);
  header.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([header, body, checksum]);
}

function createPng(width: number, height: number) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;

  const pixels = Buffer.alloc(height * (width * 4 + 1));
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 4 + 1);
    pixels[rowStart] = 0;
    for (let x = 0; x < width; x += 1) {
      const offset = rowStart + 1 + x * 4;
      pixels[offset] = x % 256;
      pixels[offset + 1] = y % 256;
      pixels[offset + 2] = 120;
      pixels[offset + 3] = 255;
    }
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", header),
    pngChunk("IDAT", deflateSync(pixels)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

describe("Worker image processing", () => {
  it("reads PNG dimensions without decoding pixel data", () => {
    expect(readImageDimensions(onePixelPng)).toEqual({ width: 1, height: 1 });
  });

  it("rejects WebP chunks whose declared size exceeds the image data", () => {
    const malformedWebp = Uint8Array.from([
      ...Buffer.from("RIFF"),
      0,
      0,
      0,
      0,
      ...Buffer.from("WEBP"),
      ...Buffer.from("JUNK"),
      255,
      255,
      255,
      255,
    ]);

    expect(readImageDimensions(malformedWebp)).toBeNull();
  });

  it("reads WebP dimensions after skipping a preceding chunk", () => {
    const webp = Buffer.alloc(42);
    webp.write("RIFF", 0);
    webp.writeUInt32LE(34, 4);
    webp.write("WEBP", 8);
    webp.write("JUNK", 12);
    webp.writeUInt32LE(4, 16);
    webp.write("VP8X", 24);
    webp.writeUInt32LE(10, 28);
    webp[36] = 0xff;
    webp[37] = 0x07;
    webp[39] = 0xff;
    webp[40] = 0x03;

    expect(readImageDimensions(new Uint8Array(webp))).toEqual({ width: 2048, height: 1024 });
  });

  it("compresses large supported images to WebP under 1 MB", async () => {
    const sourcePng = createPng(2050, 2);
    const oversizedPng = new Uint8Array(sourcePng.length + 1_100_000);
    oversizedPng.set(sourcePng);

    const compressed = await compressImageForAI(oversizedPng);

    expect(compressed.length).toBeLessThanOrEqual(MAX_IMAGE_OUTPUT_BYTES);
    expect(Array.from(compressed.slice(0, 4))).toEqual([0x52, 0x49, 0x46, 0x46]);
    expect(String.fromCharCode(...compressed.slice(8, 12))).toBe("WEBP");
    expect(readImageDimensions(compressed)?.width).toBeLessThanOrEqual(MAX_IMAGE_DIMENSION);
  });
});
