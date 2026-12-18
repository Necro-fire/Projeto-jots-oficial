import arquivo from "@/assets/jots-logo.png";

// A mesma marca do login, em negativo para os rodapés escuros.
// O recorte remove só a margem branca do arquivo original (1024 × 1024).
async function prepararMarca() {
  const img = new Image();
  img.src = arquivo;
  await img.decode();
  const marca = document.createElement("canvas");
  marca.width = 490;
  marca.height = 320;
  const ctx = marca.getContext("2d")!;
  ctx.drawImage(img, 22, 194, 980, 640, 0, 0, marca.width, marca.height);
  const pixels = ctx.getImageData(0, 0, marca.width, marca.height);
  const d = pixels.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i + 3] = d[i + 3] * (1 - d[i] / 255);
    d[i] = d[i + 1] = d[i + 2] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
  return marca;
}

let pronta: Promise<HTMLCanvasElement> | undefined;
export function marcaCatalogo() {
  return pronta ??= prepararMarca().catch(erro => {
    pronta = undefined;
    throw erro;
  });
}
