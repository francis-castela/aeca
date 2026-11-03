/**
 * Compressão de fotos no navegador (canvas). Reduz o lado maior para
 * `MAX_SIDE` px e regrava em JPEG/WebP, mantendo PNGs pequenos como estão.
 */

export const MAX_SIDE = 2000;
const QUALITY = 0.85;
/** Fotos menores que isso não precisam ser recomprimidas. */
export const COMPRESS_ABOVE_BYTES = 1024 * 1024;

export type CompressedImage = { blob: Blob; name: string; changed: boolean };

function loadBitmap(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Não foi possível ler a imagem."));
    };
    image.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY));
}

/** GIFs (animação) e imagens já leves são devolvidos sem alteração. */
export async function compressImage(blob: Blob, name: string, force = false): Promise<CompressedImage> {
  const unchanged = { blob, name, changed: false };
  if (blob.type === "image/gif" || (!force && blob.size <= COMPRESS_ABOVE_BYTES)) return unchanged;
  try {
    const image = await loadBitmap(blob);
    const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) return unchanged;
    // Fundo branco: evita fundo preto ao converter PNG transparente para JPEG.
    const keepsAlpha = blob.type === "image/png" || blob.type === "image/webp";
    if (!keepsAlpha) {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const type = keepsAlpha ? "image/webp" : "image/jpeg";
    const result = await canvasToBlob(canvas, type);
    if (!result || result.type !== type || result.size >= blob.size) return unchanged;
    const extension = type === "image/webp" ? "webp" : "jpg";
    return { blob: result, name: name.replace(/\.[^.]+$/, "") + "." + extension, changed: true };
  } catch {
    return unchanged;
  }
}
