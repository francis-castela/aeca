// Executa scripts/generate-site.ts em qualquer versão do Node, carregando o
// TypeScript pelo Vite. Usado por `npm run build` e pelo servidor do editor.
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
let loader;

export async function generateSite() {
  loader ??= createServer({
    root: ROOT,
    configFile: false,
    appType: "custom",
    logLevel: "silent",
    server: { middlewareMode: true, watch: null, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] }
  });
  const server = await loader;
  // Sempre relê o código (renderer, cabeçalho e CSS) a cada geração.
  server.moduleGraph.invalidateAll();
  const module = await server.ssrLoadModule("/scripts/generate-site.ts");
  return module.generateSite();
}

export async function closeSiteGenerator() {
  if (!loader) return;
  const server = await loader;
  loader = undefined;
  await server.close();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { written } = await generateSite();
    console.log(
      written.length
        ? `Site gerado. Arquivos atualizados: ${written.length}.\n  ${written.join("\n  ")}`
        : "Site gerado. Nenhum arquivo precisou mudar."
    );
  } catch (error) {
    console.error("Não foi possível gerar o site:", error);
    process.exitCode = 1;
  } finally {
    await closeSiteGenerator();
  }
}
