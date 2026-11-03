#!/usr/bin/env node
// Comando `editor`: inicia a API local e o servidor de desenvolvimento
// e abre o editor no navegador. Funciona em Windows, Linux e macOS.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const URL_EDITOR = "http://127.0.0.1:5173/editor.html";
const noOpen = process.argv.includes("--no-open");

if (!existsSync(resolve(ROOT, "node_modules/vite"))) {
  console.error("As dependências não estão instaladas. Rode `npm ci` na pasta do projeto e tente de novo.");
  process.exit(1);
}

function openBrowser(url) {
  const [command, args] =
    process.platform === "win32"
      ? ["cmd", ["/c", "start", "", url]]
      : process.platform === "darwin"
        ? ["open", [url]]
        : ["xdg-open", [url]];
  spawn(command, args, { stdio: "ignore", detached: true })
    .on("error", () => {})
    .unref();
}

function fail(message, error) {
  const busy = error?.code === "EADDRINUSE" || /already in use|EADDRINUSE/i.test(error?.message ?? "");
  console.error(
    busy
      ? `${message} A porta já está em uso — o editor provavelmente já está aberto em ${URL_EDITOR}.`
      : `${message} ${error?.message ?? ""}`
  );
  process.exit(1);
}

const { startEditorServer } = await import("../server/editor-server.js");
try {
  await startEditorServer();
} catch (error) {
  fail("Não foi possível iniciar a API do editor.", error);
}

const { createServer } = await import("vite");
let vite;
try {
  vite = await createServer({
    configFile: resolve(ROOT, ".editor/vite.config.ts"),
    root: ROOT
  });
  await vite.listen();
} catch (error) {
  fail("Não foi possível iniciar o servidor do editor.", error);
}

console.log("");
console.log("  Editor A.E.C.A. pronto!");
console.log(`  Endereço: ${URL_EDITOR}`);
console.log("  Para encerrar, pressione Ctrl+C.");
console.log("");
if (!noOpen) openBrowser(URL_EDITOR);

const stop = () => {
  void vite.close().finally(() => process.exit(0));
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
