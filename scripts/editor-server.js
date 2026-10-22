
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";

const HOST = "127.0.0.1";
const PORT = 4179;

const DIRECTORY = resolve("conteudo/paginas");
const FILE = resolve(DIRECTORY, "rascunho.json");
const MEDIA_DIRECTORY = resolve("public/media");

const MAX_BODY_SIZE = 12 * 1024 * 1024;

const IMAGE_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif"
};

function sendJson(res, status, data) {
  res.writeHead(status);
  res.end(JSON.stringify(data));
}

async function readRequestBody(req, limit = MAX_BODY_SIZE) {
  const chunks = [];
  let size = 0;

  for await (const chunk of req) {
    size += chunk.length;

    if (size > limit) {
      const error = new Error("Conteúdo muito grande.");
      error.statusCode = 413;
      throw error;
    }

    chunks.push(chunk);
  }

  return Buffer.concat(chunks).toString("utf8");
}

const server = createServer(async (req, res) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");

  try {
    if (req.url === "/api/media" && req.method === "POST") {
      let data;

      try {
        data = JSON.parse(await readRequestBody(req));
      } catch (error) {
        if (error.statusCode === 413) {
          sendJson(res, 413, { error: error.message });
          return;
        }

        sendJson(res, 400, { error: "Dados da imagem inválidos." });
        return;
      }

      if (
        !data ||
        typeof data.type !== "string" ||
        typeof data.data !== "string"
      ) {
        sendJson(res, 400, { error: "Arquivo de imagem inválido." });
        return;
      }

      const extension = IMAGE_TYPES[data.type];

      if (!extension) {
        sendJson(res, 415, {
          error: "Formato não permitido. Use JPG, PNG, WebP ou GIF."
        });
        return;
      }

      const base64 = data.data.replace(/\s/g, "");

      if (
        !base64 ||
        base64.length % 4 !== 0 ||
        !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64)
      ) {
        sendJson(res, 400, { error: "Dados da imagem inválidos." });
        return;
      }

      const buffer = Buffer.from(base64, "base64");

      if (buffer.length === 0 || buffer.length > 8 * 1024 * 1024) {
        sendJson(res, 413, {
          error: "A imagem deve ter no máximo 8 MB."
        });
        return;
      }

      // Confere a assinatura do arquivo, não apenas sua extensão.
      const signatures = {
        jpg: buffer.length >= 3 &&
          buffer[0] === 0xff &&
          buffer[1] === 0xd8 &&
          buffer[2] === 0xff,
        png: buffer.length >= 8 &&
          buffer.subarray(0, 8).equals(
            Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
          ),
        webp: buffer.length >= 12 &&
          buffer.toString("ascii", 0, 4) === "RIFF" &&
          buffer.toString("ascii", 8, 12) === "WEBP",
        gif: buffer.length >= 6 &&
          ["GIF87a", "GIF89a"].includes(buffer.toString("ascii", 0, 6))
      };

      if (!signatures[extension]) {
        sendJson(res, 415, {
          error: "O conteúdo do arquivo não corresponde ao formato informado."
        });
        return;
      }

      await mkdir(MEDIA_DIRECTORY, { recursive: true });

      const filename = `${randomUUID()}.${extension}`;
      await writeFile(resolve(MEDIA_DIRECTORY, filename), buffer, {
        flag: "wx"
      });

      sendJson(res, 201, {
        success: true,
        url: `/media/${filename}`
      });
      return;
    }

    if (req.url !== "/api/draft") {
      sendJson(res, 404, { error: "Rota não encontrada." });
      return;
    }

    if (req.method === "GET") {
      try {
        const content = await readFile(FILE, "utf8");
        sendJson(res, 200, JSON.parse(content));
      } catch (error) {
        if (error.code !== "ENOENT") throw error;

        sendJson(res, 200, { title: "", content: "" });
      }

      return;
    }

    if (req.method === "POST") {
      let draft;

      try {
        draft = JSON.parse(await readRequestBody(req));
      } catch (error) {
        if (error.statusCode === 413) {
          sendJson(res, 413, { error: error.message });
          return;
        }

        sendJson(res, 400, { error: "JSON inválido." });
        return;
      }

      if (
        !draft ||
        typeof draft.title !== "string" ||
        typeof draft.content !== "string"
      ) {
        sendJson(res, 400, {
          error: "Formato de rascunho inválido."
        });
        return;
      }

      await mkdir(DIRECTORY, { recursive: true });

      await writeFile(
        FILE,
        JSON.stringify(
          {
            title: draft.title,
            content: draft.content,
            updatedAt: new Date().toISOString()
          },
          null,
          2
        ) + "\n",
        "utf8"
      );

      sendJson(res, 200, { success: true });
      return;
    }

    res.setHeader("Allow", "GET, POST");
    sendJson(res, 405, { error: "Método não permitido." });
  } catch (error) {
    console.error("Erro no servidor do editor:", error);

    if (!res.headersSent) {
      sendJson(res, 500, {
        error: "Erro interno ao acessar os arquivos."
      });
    }
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Servidor do editor ativo em http://${HOST}:${PORT}`);
  console.log("Este servidor aceita conexões somente do computador local.");
});
