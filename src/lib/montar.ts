// Trabalha apenas sobre uma cópia das duas imagens públicas.
export function montar(
  imgs: HTMLImageElement[],
  pos: number[],
  nivel: number,
  inteira: boolean,
  dados: { titulo: string; info: string; medidas: string },
  suave = false,
) {
  const c = document.createElement("canvas");
  c.width = 1200;
  c.height = 1240;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, 1200, 1240);
  const faixa = 100, inicio = 530 - faixa / 2;
  const moldura = new Path2D();
  moldura.roundRect(40, 20, 1120, 1200, 42);
  g.save();
  if (!suave) g.clip(moldura);
  const linhas = suave ? 560 : 510;
  const camada = document.createElement("canvas");
  camada.width = 1120;
  camada.height = linhas;
  const ctx = camada.getContext("2d")!;
  for (let i = 0; i < 2; i++) {
    const img = imgs[i],
      w = img.naturalWidth,
      h = img.naturalHeight;
    const escala = inteira ? Math.min(1120 / w, 510 / h) : 1120 / w;
    const altura = Math.min(h, 510 / escala),
      top = Math.min(
        h - altura,
        Math.max(0, (h * (pos[i] + (h > w ? (i ? 11 : 7) : 0))) / 100 - altura / 2),
      );
    const origem = suave ? (i ? inicio : 10) : (i ? 710 : 20);
    const margem = (510 - altura * escala) / 2 + (suave && i ? 60 : 0);
    const x = (1120 - w * escala) / 2;
    const y = margem - top * escala;
    if (!nivel && !suave) {
      g.save();
      g.beginPath();
      g.rect(40, origem, 1120, linhas);
      g.clip();
      g.drawImage(img, 40 + x, origem + y, w * escala, h * escala);
      g.restore();
      continue;
    }
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 1120, linhas);
    ctx.drawImage(img, x, y, w * escala, h * escala);
    const pixels = ctx.getImageData(0, 0, 1120, linhas),
      d = pixels.data;
    // Estima o fundo por faixa. Preserva tons escuros e áreas saturadas.
    const hist = new Uint32Array(256);
    for (let row = 0; nivel && row < linhas; row += 8) {
      const start = row * 4480,
        end = Math.min(start + 8 * 4480, d.length);
      hist.fill(0);
      let count = 0;
      for (let j = start; j < end; j += 12) {
        const v = d[j + 1];
        if (v < 250 && Math.abs(d[j] - d[j + 2]) < 42) {
          hist[v]++;
          count++;
        }
      }
      if (count < 40) continue;
      let alvo = 0,
        total = 0;
      while (total < count * 0.74) total += hist[alvo++];
      const piso = Math.max(78, alvo - 49);
      for (let j = start; j < end; j += 4) {
        const r = d[j],
          v = d[j + 1],
          b = d[j + 2],
          cor = Math.max(r, v, b) - Math.min(r, v, b);
        const luminosidade = Math.min(1, Math.max(0, (v - piso) / 39));
        const saturacao = Math.min(1, Math.max(0, (48 - cor) / 30));
        const a = Math.min(1, (nivel / 200) * luminosidade * saturacao);
        for (let k = j; k < j + 3; k++) d[k] += (255 - d[k]) * a;
      }
    }
    if (suave && i) {
      // Pesos complementares evitam que o branco apareça entre as fotos.
      const anterior = g.getImageData(40, inicio, 1120, faixa).data;
      for (let row = 0; row < faixa; row++) {
        const t = row / (faixa - 1);
        const peso = t * t * (3 - 2 * t);
        for (let j = row * 4480; j < (row + 1) * 4480; j++)
          d[j] = anterior[j] * (1 - peso) + d[j] * peso;
      }
    }
    ctx.putImageData(pixels, 0, 0);
    g.drawImage(camada, 40, origem);
  }
  camada.width = camada.height = 1;
  g.fillStyle = "#070707";
  if (suave) g.fillRect(0, 1060, 1200, 180);
  else g.fillRect(40, 529, 1120, 182);
  g.restore();
  g.strokeStyle = "#070707";
  g.lineWidth = 5;
  if (!suave) g.stroke(moldura);
  else g.translate(0, 530);
  g.fillStyle = "#fff";
  g.font = "bold 46px Arial, sans-serif";
  g.fillText(dados.titulo, 72, 589, 810);
  g.textAlign = "right";
  g.font = "bold italic 39px Arial, sans-serif";
  g.fillText("JOTS", 1128, 589);
  g.textAlign = "left";
  g.font = "32px Arial, sans-serif";
  g.fillText(dados.info, 72, 638, 1056);
  g.fillStyle = "#ddd";
  g.font = "30px Arial, sans-serif";
  g.fillText(dados.medidas, 72, 682, 1056);
  const result = c.toDataURL("image/jpeg", 0.94);
  c.width = c.height = 1;
  return result;
}
