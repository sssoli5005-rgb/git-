const BASE64_CHUNK_SIZE = 3 * 32_768;

export async function preprocessImage(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!bytes.length) throw new Error("Image file is empty.");
  const chunks: string[] = [];

  for (let offset = 0; offset < bytes.length; offset += BASE64_CHUNK_SIZE) {
    const end = Math.min(offset + BASE64_CHUNK_SIZE, bytes.length);
    let binary = "";
    for (let index = offset; index < end; index += 1) {
      binary += String.fromCharCode(bytes[index]!);
    }
    chunks.push(btoa(binary));
  }

  return chunks.join("");
}

export function getMimeType(file: File): string {
  return file.type || "image/jpeg";
}
