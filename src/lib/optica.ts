import { faixa } from "./faixa";
import type { Worker } from "tesseract.js";
export function quadro(
  src: HTMLVideoElement | HTMLImageElement,
  zoom: number,
  haste: boolean,
  guiar = false,
) {
  const w = src instanceof HTMLVideoElement ? src.videoWidth : src.naturalWidth;
  const h =
    src instanceof HTMLVideoElement ? src.videoHeight : src.naturalHeight;
  const largura = (Math.min(w, h * 4/3) / zoom) * (guiar ? 444/472 : 1);
  const altura = largura * (guiar ? 176/888 : haste ? 0.116 : 0.75);
  const canvas = document.createElement("canvas");
  canvas.width = guiar ? 888 : haste ? 1056 : Math.min(1500, Math.round(largura));
  canvas.height = guiar ? 176 : haste ? 126 : Math.round((canvas.width * altura) / largura);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(
    src,
    (w - largura) / 2,
    (h - altura) / 2,
    largura,
    altura,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  return canvas;
}

// Calcula a luminosidade em torno de cada letra para compensar reflexos.
export function contraste(
  d: Uint8ClampedArray,
  w: number,
  h: number,
  local: boolean,
) {
  const soma = new Int32Array((w + 1) * (h + 1)),
    passo = w + 1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = y * passo + x;
      soma[k + passo + 1] =
        soma[k + passo] + soma[k + 1] - soma[k] + d[y * w + x];
    }
  const media = soma[soma.length - 1] / (w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const a = Math.max(0, x - 25),
        b = Math.min(w, x + 26),
        c = Math.max(0, y - 24),
        e = Math.min(h, y + 25);
      const vizinha =
        (soma[e * passo + b] -
          soma[e * passo + a] -
          soma[c * passo + b] +
          soma[c * passo + a]) /
        ((b - a) * (e - c));
      const i = y * w + x;
      d[i] = local
        ? 235 - 4 * (d[i] - vizinha)
        : 175 + (media < 135 ? -2.4 : 2.4) * (d[i] - media);
    }
  return d;
}

export function realcar(c: HTMLCanvasElement, local: boolean, recorte: boolean, guiar?: boolean): HTMLCanvasElement;
export function realcar(c: HTMLCanvasElement, local: boolean, recorte: boolean, guiar: true, alternar: true): HTMLCanvasElement | undefined;
export function realcar(
  c: HTMLCanvasElement,
  local: boolean,
  recorte: boolean,
  guiar = false,
  alternar = false,
) {
  const w = c.width,
    h = c.height;
  const pixels = c.getContext("2d")!.getImageData(0, 0, w, h);
  const cinza = new Uint8ClampedArray(w * h);
  for (let i = 0; i < cinza.length; i++) cinza[i] = pixels.data[i * 4 + 1];
  const rec = guiar && faixa(cinza, w, h, alternar);
  if (alternar && !rec) return;
  if (rec) {
    const out = document.createElement("canvas");
    out.width = rec.width;
    out.height = rec.height;
    const ctx = out.getContext("2d")!;
    const im = ctx.createImageData(rec.width, rec.height);
    rec.gray.forEach((valor,i) => {
      im.data[4*i] = im.data[4*i+1] = im.data[4*i+2] = valor;
      im.data[4*i+3] = 255;
    });
    ctx.putImageData(im,0,0);
    return out;
  }
  contraste(cinza, w, h, local);
  for (let i = 0; i < cinza.length; i++)
    pixels.data[i * 4] =
      pixels.data[i * 4 + 1] =
      pixels.data[i * 4 + 2] =
        cinza[i];
  const out = document.createElement("canvas");
  out.width = recorte ? 892 : w;
  out.height = recorte ? 110 : h;
  const ctx = out.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, out.width, out.height);
  if (recorte) ctx.putImageData(pixels, 16 - 98, 16 - 24, 98, 24, 860, 78);
  else ctx.putImageData(pixels, 0, 0);
  return out;
}

let modulo: Promise<typeof import("zxing-wasm/reader")> | undefined;
export async function barras(canvas: HTMLCanvasElement) {
  modulo ??= import("zxing-wasm/reader").then((z) => {
    z.prepareZXingModule({
      overrides: {
        locateFile: () => location.origin + "/leitor/zxing_reader.wasm",
      },
    });
    return z;
  });
  const z = await modulo;
  const pixels = canvas
    .getContext("2d")!
    .getImageData(0, 0, canvas.width, canvas.height);
  const leituras = await z.readBarcodes(pixels, {
    formats: ["Code128", "EAN13", "EAN8", "UPCA"],
    tryRotate: true,
    tryHarder: true,
  });
  return [...new Set(leituras.map((l) => l.text))];
}

export async function iniciarOCR(modo?: "cadastro"): Promise<Worker> {
  const t = await import("tesseract.js");
  const base = location.origin + "/leitor";
  const worker = await t.createWorker("eng", 1, {
    workerPath: base + "/worker.min.js",
    workerBlobURL: false,
    corePath: base + "/tesseract-core-lstm.wasm.js",
    langPath: base,
    gzip: false,
    // O cache guarda apenas os dados de idioma distribuídos com o site.
    cacheMethod: modo === "cadastro" ? "write" : "none",
    cachePath: "jots-leitor-eng-best-int-v1",
    errorHandler: () => {},
  });
  try {
    await worker.setParameters({
      tessedit_pageseg_mode: t.PSM.SINGLE_LINE,
      tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789- ",
    });
    return worker;
  } catch (erro) {
    await worker.terminate();
    throw erro;
  }
}
