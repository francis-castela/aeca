export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export async function imageMimeType(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every(
      (byte, index) => bytes[index] === byte
    )
  ) {
    return "image/png";
  }
  const signature = new TextDecoder().decode(bytes);
  if (signature.startsWith("GIF87a") || signature.startsWith("GIF89a")) {
    return "image/gif";
  }
  if (signature.slice(0, 4) === "RIFF" && signature.slice(8, 12) === "WEBP") {
    return "image/webp";
  }
  throw new Error(`“${file.name}”: selecione uma imagem JPG, PNG, WebP ou GIF válida.`);
}
