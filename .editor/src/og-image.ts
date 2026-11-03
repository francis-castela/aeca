/**
 * Imagem de compartilhamento (OG): sempre JPG, no máximo 1200 px de largura
 * por 627 px de altura (proporção original preservada) e até 300 KB.
 */

export const OG_MAX_WIDTH = 1200;
export const OG_MAX_HEIGHT = 627;
export const OG_MAX_BYTES = 300 * 1024;

/** Reduz para caber no limite, sem deformar e sem ampliar. */
export function fitWithin(
  width: number,
  height: number,
  maxWidth = OG_MAX_WIDTH,
  maxHeight = OG_MAX_HEIGHT
): { width: number; height: number } {
  const scale = Math.min(1, maxWidth / width, maxHeight / height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale))
  };
}

function loadImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Não foi possível ler essa imagem."));
    };
    image.src = url;
  });
}

function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

/** Converte qualquer imagem em JPG dentro dos limites da imagem OG. */
export async function convertToOgJpeg(source: Blob): Promise<Blob> {
  const image = await loadImage(source);
  let { width, height } = fitWithin(image.naturalWidth, image.naturalHeight);
  for (let attempt = 0; attempt < 8; attempt++) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Seu navegador não conseguiu converter a imagem.");
    // JPG não tem transparência: fundo branco evita áreas pretas.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    for (const quality of [0.9, 0.8, 0.7, 0.6, 0.5, 0.4]) {
      const blob = await toJpeg(canvas, quality);
      if (!blob) throw new Error("Seu navegador não conseguiu converter a imagem.");
      if (blob.size <= OG_MAX_BYTES) return blob;
    }
    width = Math.max(1, Math.round(width * 0.85));
    height = Math.max(1, Math.round(height * 0.85));
  }
  throw new Error("Não foi possível deixar essa imagem com menos de 300 KB.");
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("Erro ao ler a imagem."));
    reader.readAsDataURL(blob);
  });
}

/** Grava a imagem OG (já convertida em JPG) da página. Devolve o caminho (ex.: /og/x-og.jpg). */
export async function saveOgImage(slug: string, jpeg: Blob): Promise<string> {
  const response = await fetch("/api/og-images", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slug, data: await toBase64(jpeg) })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || typeof result.url !== "string") {
    throw new Error(result.error || "Falha ao salvar a imagem de compartilhamento.");
  }
  return result.url;
}

/** Baixa uma imagem por endereço; sites sem permissão (CORS) precisam de outra via. */
export async function fetchImageBlob(url: string): Promise<Blob> {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error("falha");
    return await response.blob();
  } catch {
    throw new Error(
      "Não foi possível baixar a imagem desse endereço. Salve-a no computador e escolha “Do computador”."
    );
  }
}
