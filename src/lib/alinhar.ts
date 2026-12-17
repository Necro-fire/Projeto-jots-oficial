// Busca a linha com maior concentração de traços finos claros na haste.
export function alinhar(img: HTMLImageElement, centro?: number) {
  const c = document.createElement("canvas"),
    w = (c.width = 900),
    h = (c.height = Math.min(
      1800,
      Math.round((w * img.naturalHeight) / img.naturalWidth),
    ));
  try {
    c.getContext("2d")!.drawImage(img, 0, 0, w, h);
    return alinharPixels(c, centro);
  } finally {
    c.width = c.height = 1;
  }
}

function alinharPixels(c: HTMLCanvasElement, centro?: number) {
  const { width: w, height: h } = c;
  const d = c.getContext("2d")!.getImageData(0, 0, w, h).data;
  const xs: number[] = [],
    ys: number[] = [];
  for (let y = 9; y < h - 9; y += 2)
    for (let x = 9; x < w - 9; x += 2) {
      const i = (y * w + x) * 4 + 1,
        v = d[i] - 32;
      if (
        (v > d[i - 28] && v > d[i + 28]) ||
        (v > d[i - 28 * w] && v > d[i + 28 * w])
      ) {
        xs.push(x - w / 2);
        ys.push(y - h / 2);
      }
    }
  if (xs.length < 70 || xs.length > 40000) return;
  let score = 0,
    theta = 0,
    dy = 0;
  const hist = new Int32Array(2500);
  for (let a = -60; a <= 60; a++) {
    const t = (a * Math.PI) / 180,
      s = Math.sin(t),
      b = Math.cos(t);
    hist.fill(0);
    for (let j = 0; j < xs.length; j++)
      hist[Math.round(ys[j] * b - xs[j] * s) + 1250]++;
    let count = 0;
    for (let j = 0; j < hist.length; j++) {
      count += hist[j] - (hist[j - 32] || 0);
      const off = j - 1266;
      if (centro !== undefined && Math.abs(off - (centro - 0.5) * h * b) > 68)
        continue;
      if (count > score) {
        score = count;
        theta = t;
        dy = off;
      }
    }
  }
  if (score < 60) return;
  const out = document.createElement("canvas");
  out.width = 1000;
  out.height = 116;
  const ctx = out.getContext("2d")!;
  ctx.fillStyle = "black";
  ctx.fillRect(0, 0, 1000, 116);
  ctx.translate(500, 58 - dy);
  ctx.rotate(-theta);
  ctx.drawImage(c, -w / 2, -h / 2);
  return out;
}
export function contraste(c: HTMLCanvasElement, limiar: number) {
  const a = document.createElement("canvas");
  a.width = c.width;
  a.height = c.height - 40;
  const ctx = a.getContext("2d")!;
  ctx.drawImage(c, 0, -20);
  const im = ctx.getImageData(0, 0, a.width, a.height),
    d = im.data;
  for (let j = 0; j < d.length; j += 4)
    d[j] = d[j + 1] = d[j + 2] = d[j + 1] > limiar ? 0 : 255;
  ctx.putImageData(im, 0, 0);
  return a;
}
