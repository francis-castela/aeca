export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function encodeSlug(slug: string): string {
  return slug.split("/").map(encodeURIComponent).join("/");
}

export async function readError(response: Response): Promise<string> {
  try {
    const data: { error?: string } = await response.json();
    return data.error ?? `HTTP ${response.status}`;
  } catch {
    return `HTTP ${response.status}`;
  }
}
