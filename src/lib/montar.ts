import { desenharClip, type fotosExtras } from "./montagemClip";
import { alturaVista, larguraVista, enquadrar } from "./enquadramento";

// Trabalha apenas sobre uma cópia das duas imagens públicas.
export function montar(
  imgs: HTMLImageElement[],
  pos: number[],
  nivel: number,
  inteira: boolean,
  dados: { titulo: string; info: string; medidas: string; extras?: ReturnType<typeof fotosExtras> },
  suave = false,
) {
  const c = document.createElement("canvas");
  c.width = 1200;
  c.height = 1240;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, 1200, 1240);
  const moldura = new Path2D();
  moldura.roundRect(40, 20, 1120, 1200, 42);
  g.save();
  const clip = dados.extras?.length && imgs.length === 2 + dados.extras.length;
  if (clip && dados.extras) {
    suave = true;
    desenharClip(g,imgs,dados.extras);
  }
  if (!suave) g.clip(moldura);
  const linhas = suave ? alturaVista : 510;
  const camada = document.createElement("canvas");
  camada.width = larguraVista;
  camada.height = linhas;
  const ctx = camada.getContext("2d")!;
  for (let i = 0; !clip && i < 2; i++) {
    const img = imgs[i],
      w = img.naturalWidth,
      h = img.naturalHeight;
    // Frente e lateral encostam sem misturar pixels nem clarear as bordas.
    const origem = suave ? 10 + i * alturaVista : (i ? 710 : 20);
    const [x, y, largura, altura] = enquadrar(w, h, i === 1, pos[i], inteira, linhas);
    if (!nivel) {
      g.save();
      g.beginPath();
      g.rect(40, origem, 1120, linhas);
      g.clip();
      g.drawImage(img, 40 + x, origem + y, largura, altura);
      g.restore();
      continue;
    }
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 1120, linhas);
    ctx.drawImage(img, x, y, largura, altura);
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
