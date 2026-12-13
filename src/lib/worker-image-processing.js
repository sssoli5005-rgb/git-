import decodeJpeg, { init as initJpegDecoder } from "@jsquash/jpeg/decode";
import JPEG_DECODER_WASM from "@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm?module";
import decodePng, { init as initPngDecoder } from "@jsquash/png/decode";
import PNG_DECODER_WASM from "@jsquash/png/codec/pkg/squoosh_png_bg.wasm?module";
import resizeImage, { initResize } from "@jsquash/resize";
import RESIZE_WASM from "@jsquash/resize/lib/resize/pkg/squoosh_resize_bg.wasm?module";
import decodeWebp, { init as initWebpDecoder } from "@jsquash/webp/decode";
import encodeWebp, { init as initWebpEncoder } from "@jsquash/webp/encode";
import WEBP_DECODER_WASM from "@jsquash/webp/codec/dec/webp_dec.wasm?module";
import WEBP_ENCODER_WASM from "@jsquash/webp/codec/enc/webp_enc_simd.wasm?module";

export const MAX_IMAGE_INPUT_BYTES = 20 * 1024 * 1024;
export const MAX_IMAGE_OUTPUT_BYTES = 1_000_000;
export const MAX_IMAGE_DIMENSION = 2048;
const MAX_DECODED_PIXELS = 8_000_000;
let codecInitialization;

function initializeCodecs() {
  if (!codecInitialization) {
    codecInitialization = Promise.all([
      initJpegDecoder(JPEG_DECODER_WASM),
      initPngDecoder(PNG_DECODER_WASM),
      initWebpDecoder(WEBP_DECODER_WASM),
      initWebpEncoder(WEBP_ENCODER_WASM),
      initResize(RESIZE_WASM),
    ]).catch((error) => {
      codecInitialization = undefined;
      throw error;
    });
  }
  return codecInitialization;
}

function readUint24LE(bytes, offset) {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}

function readWebpDimensions(bytes) {
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const chunk = String.fromCharCode(...bytes.slice(offset, offset + 4));
    const chunkLength =
      bytes[offset + 4] +
      bytes[offset + 5] * 0x100 +
      bytes[offset + 6] * 0x10000 +
      bytes[offset + 7] * 0x1000000;
    const dataOffset = offset + 8;
    if (chunk === "VP8X" && dataOffset + 10 <= bytes.length) {
      return {
        width: readUint24LE(bytes, dataOffset + 4) + 1,
        height: readUint24LE(bytes, dataOffset + 7) + 1,
      };
    }
    if (chunk === "VP8 " && dataOffset + 10 <= bytes.length) {
      return {
        width: ((bytes[dataOffset + 7] << 8) | bytes[dataOffset + 6]) & 0x3fff,
        height: ((bytes[dataOffset + 9] << 8) | bytes[dataOffset + 8]) & 0x3fff,
      };
    }
    if (chunk === "VP8L" && dataOffset + 5 <= bytes.length && bytes[dataOffset] === 0x2f) {
      return {
        width: 1 + (((bytes[dataOffset + 2] & 0x3f) << 8) | bytes[dataOffset + 1]),
        height:
          1 +
          (((bytes[dataOffset + 4] & 0x0f) << 10) |
            (bytes[dataOffset + 3] << 2) |
            ((bytes[dataOffset + 2] & 0xc0) >> 6)),
      };
    }
    const nextOffset = dataOffset + chunkLength + (chunkLength % 2);
    if (!chunkLength || nextOffset > bytes.length) break;
    offset = nextOffset;
  }
  return null;
}

export function readImageDimensions(bytes) {
  if (
    bytes.length >= 24 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return {
      width: bytes[16] * 0x1000000 + (bytes[17] << 16) + (bytes[18] << 8) + bytes[19],
      height: bytes[20] * 0x1000000 + (bytes[21] << 16) + (bytes[22] << 8) + bytes[23],
    };
  }
  if (bytes.length >= 12 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 4 < bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      while (bytes[offset] === 0xff) offset += 1;
      const marker = bytes[offset];
      offset += 1;
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        continue;
      }
      if (marker === 0xd9 || marker === 0xda) break;
      const segmentLength = (bytes[offset] << 8) | bytes[offset + 1];
      if (segmentLength < 2 || offset + segmentLength > bytes.length) break;
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        return {
          height: (bytes[offset + 3] << 8) | bytes[offset + 4],
          width: (bytes[offset + 5] << 8) | bytes[offset + 6],
        };
      }
      offset += segmentLength;
    }
  }
  if (
    bytes.length >= 16 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return readWebpDimensions(bytes);
  }
  return null;
}

function decodeImage(bytes, mimeType) {
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  if (mimeType === "image/jpeg") {
    return decodeJpeg(buffer, { preserveOrientation: true });
  }
  if (mimeType === "image/png") return decodePng(buffer);
  if (mimeType === "image/webp") return decodeWebp(buffer);
  throw new Error("Unsupported image format.");
}

function imageDataUrlMimeType(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "image/png";
  }
  if (
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return "image/webp";
  }
  return "";
}

export async function compressImageForAI(input) {
  const bytes = input instanceof Uint8Array ? input : Uint8Array.from(input);
  if (!bytes.length) throw new Error("Image is empty.");
  if (bytes.length > MAX_IMAGE_INPUT_BYTES) {
    const error = new Error("Image exceeds the 20 MB processing limit.");
    error.code = "image_too_large";
    throw error;
  }

  const mimeType = imageDataUrlMimeType(bytes);
  const dimensions = readImageDimensions(bytes);
  if (
    !mimeType ||
    !dimensions ||
    !Number.isSafeInteger(dimensions.width) ||
    !Number.isSafeInteger(dimensions.height) ||
    dimensions.width < 1 ||
    dimensions.height < 1
  ) {
    if (bytes.length <= MAX_IMAGE_OUTPUT_BYTES) return bytes;
    const error = new Error("Image format or dimensions are invalid.");
    error.code = "invalid_image";
    throw error;
  }
  if (dimensions.width * dimensions.height > MAX_DECODED_PIXELS) {
    const error = new Error("Image dimensions exceed the Worker processing limit.");
    error.code = "image_dimensions_too_large";
    throw error;
  }
  if (
    bytes.length <= MAX_IMAGE_OUTPUT_BYTES &&
    Math.max(dimensions.width, dimensions.height) <= MAX_IMAGE_DIMENSION
  ) {
    return bytes;
  }

  await initializeCodecs();
  const decoded = await decodeImage(bytes, mimeType);
  const maxDimension = Math.max(decoded.width, decoded.height);
  const targetDimensions = [];
  let targetMax = Math.min(maxDimension, MAX_IMAGE_DIMENSION);
  targetDimensions.push(targetMax);
  while (targetMax > 512) {
    targetMax = Math.max(512, Math.floor(targetMax * 0.8));
    targetDimensions.push(targetMax);
  }

  for (const target of targetDimensions) {
    const scale = Math.min(1, target / maxDimension);
    const width = Math.max(1, Math.round(decoded.width * scale));
    const height = Math.max(1, Math.round(decoded.height * scale));
    const resized =
      width === decoded.width && height === decoded.height
        ? decoded
        : await resizeImage(decoded, { width, height, method: "lanczos3" });

    for (const quality of target <= 512 ? [86, 78, 70, 62, 54] : [86, 78, 70]) {
      const encoded = new Uint8Array(
        await encodeWebp(resized, { quality, method: 5, use_sharp_yuv: 1 }),
      );
      if (encoded.length <= MAX_IMAGE_OUTPUT_BYTES) return encoded;
    }
  }

  const error = new Error("Unable to compress image below 1 MB.");
  error.code = "image_compression_failed";
  throw error;
}
