import { afterEach, describe, expect, it, vi } from "vitest";
import { Blob as BlobNode } from "node:buffer";
import { PDFDocument } from "pdf-lib";
import { gerarCatalogoPdf } from "./catalogoPdf";

// Cabeçalho mínimo de JPEG com a largura informada (o pdf-lib só lê as dimensões).
const jpeg = (largura: number) =>
  new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 8, 0, 10, largura >> 8, largura & 255, 3, 1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0, 0xff, 0xd9]);
// O Blob do jsdom não tem arrayBuffer(); o do navegador e o do Node têm.
const resposta = (url: string) => ({ ok: url !== "quebrada", blob: async () => new BlobNode([jpeg(Number(url))]) });
const ler = (blob: Blob) =>
  new Promise<ArrayBuffer>((resolve) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(leitor.result as ArrayBuffer);
    leitor.readAsArrayBuffer(blob);
  });

afterEach(() => vi.unstubAllGlobals());

describe("catálogo em PDF", () => {
  it("mantém a ordem, uma foto por página, e conta as que falharam", async () => {
    vi.stubGlobal("fetch", async (url: string) => resposta(url));
    const feitas: number[] = [];

    const { pdf, paginas, falhas } = await gerarCatalogoPdf(
      ["10", "20", "quebrada", "30", "40", "50", "60", "70"],
      (n) => feitas.push(n),
    );

    expect({ paginas, falhas }).toEqual({ paginas: 7, falhas: 1 });
    expect(feitas).toEqual([6, 8]);
    const doc = await PDFDocument.load(new Uint8Array(await ler(pdf)));
    expect(doc.getPageCount()).toBe(7);
  });

  it("avisa quando nenhuma foto pôde ser lida", async () => {
    vi.stubGlobal("fetch", async () => ({ ok: false }));
    await expect(gerarCatalogoPdf(["a"])).rejects.toThrow("ao menos uma foto");
  });
});
