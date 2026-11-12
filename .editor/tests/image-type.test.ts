import assert from "node:assert/strict";
import { test } from "node:test";
import { imageMimeType } from "../src/image-type.ts";

test("reconhece o conteúdo mesmo quando extensão ou tipo informado não correspondem", async () => {
  const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10])], "foto.webp", { type: "image/webp" });
  assert.equal(await imageMimeType(png), "image/png");

  const webp = new File([new TextEncoder().encode("RIFF1234WEBP")], "foto.png", { type: "image/png" });
  assert.equal(await imageMimeType(webp), "image/webp");
  const jpeg = new File([new Uint8Array([0xff, 0xd8, 0xff])], "foto.jpg");
  assert.equal(await imageMimeType(jpeg), "image/jpeg");
  const gif = new File([new TextEncoder().encode("GIF89a")], "animacao.gif", { type: "image/gif" });
  assert.equal(await imageMimeType(gif), "image/gif");
});

test("rejeita arquivo inválido mesmo quando o navegador informa tipo de imagem", async () => {
  const invalid = new File(["não é uma imagem"], "foto.webp", { type: "image/webp" });
  await assert.rejects(imageMimeType(invalid), /foto\.webp.*imagem.*válida/);
});
