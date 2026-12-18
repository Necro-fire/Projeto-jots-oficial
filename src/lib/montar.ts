import { desenharClip, divisorClip, type fotosExtras } from "./montagemClip";
import { alturaVista, larguraVista, enquadrar } from "./enquadramento";

// Sobreposição entre a frente e a lateral. SOBRA é quanto cada foto invade a vizinha
// (zona de 2 × SOBRA px) e APROXIMA é quanto cada armação se desloca em direção à outra.
export const SOBRA = 130;
export const APROXIMA = 60;

// Trabalha apenas sobre uma cópia das duas imagens públicas.
export function montar(
  imgs: HTMLImageElement[],
  pos: number[],
  nivel: number,
  inteira: boolean,
  dados: { titulo: string; info: string; medidas: string; extras?: ReturnType<typeof fotosExtras> },
  marca: HTMLCanvasElement,
  suave = true,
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
  const area = clip ? divisorClip(imgs.length - 2) - 36 : larguraVista;
  const margem = clip ? 18 : 40;
  const sobra = suave ? SOBRA : 0;
  const aprox = suave ? APROXIMA : 0;
  const camada = document.createElement("canvas");
  camada.width = area;
  camada.height = linhas + sobra;
  const ctx = camada.getContext("2d")!;
  for (let i = 0; i < 2; i++) {
    const img = imgs[i], w = img.naturalWidth, h = img.naturalHeight;
    const origem = suave ? 10 + i * (linhas - sobra) : (i ? 710 : 20);
    const [x, y, largura, altura] = enquadrar(w, h, i === 1, pos[i], inteira, linhas, area);
    // Usa o excedente da foto acima/abaixo do visor sem deslocar a armação.
    // A frente desce e a lateral sobe: as duas armações passam a se cruzar na zona comum.
    const topo = y + (i ? sobra : 0) + (i ? -aprox : aprox);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, area, camada.height);
    ctx.drawImage(img, x, topo, largura, altura);
    // Fotos já recortadas podem terminar na emenda. Estenda só o fundo que falta.
    if (sobra && topo + altura < camada.height) {
      ctx.drawImage(img, 0, h - 1, w, 1, x, topo + altura - 0.5, largura, camada.height - topo - altura + 0.5);
    }
    if (sobra && topo > 0) {
      ctx.drawImage(img, 0, 0, w, 1, x, 0, largura, topo + 0.5);
    }
    if (nivel) ajustarFundo(ctx, nivel);
    if (sobra) {
      const zona = 2 * sobra;
      if (i) {
        // A lateral entra na zona comum, já com a haste e o aro visíveis.
        const mascara = ctx.createLinearGradient(0, 0, 0, zona * 0.4);
        for (let j = 0; j <= 16; j++) {
          const t = j / 16;
          mascara.addColorStop(t, "rgba(0,0,0," + t * t * (3 - 2 * t) + ")");
        }
        ctx.save();
        ctx.globalCompositeOperation = "destination-in";
        ctx.fillStyle = mascara;
        ctx.fillRect(0, 0, area, camada.height);
        ctx.restore();
      } else {
        // A frente esmaece no fim da zona, sobrando só o fundo da lateral.
        const inicio = linhas - sobra + zona * 0.35;
        const fim = linhas + sobra;
        const m = ctx.createLinearGradient(0, inicio, 0, fim);
        m.addColorStop(0, "rgba(0,0,0,1)");
        for (let j = 1; j <= 16; j++) {
          const t = j / 16;
          m.addColorStop(t, "rgba(0,0,0," + (1 - t * t * (3 - 2 * t)) + ")");
        }
        ctx.save();
        ctx.globalCompositeOperation = "destination-in";
        ctx.fillStyle = m;
        ctx.fillRect(0, 0, area, camada.height);
        ctx.restore();
      }
    }
    // "darken" mantém o escuro das duas armações onde elas se cruzam, sem clarear nenhuma.
    g.globalCompositeOperation = i && sobra ? "darken" : "source-over";
    g.drawImage(camada, margem, origem);
    g.globalCompositeOperation = "source-over";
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
  const larguraMarca = 168;
  const alturaMarca = larguraMarca * marca.height / marca.width;
  g.drawImage(marca, 1128 - larguraMarca, 620 - alturaMarca / 2, larguraMarca, alturaMarca);
  g.font = "32px Arial, sans-serif";
  g.fillText(dados.info, 72, 638, 862);
  g.fillStyle = "#ddd";
  g.font = "30px Arial, sans-serif";
  g.fillText(dados.medidas, 72, 682, 862);
  const result = c.toDataURL("image/jpeg", 0.94);
  c.width = c.height = 1;
  return result;
}

function ajustarFundo(ctx: CanvasRenderingContext2D, nivel: number) {
  const { width: area, height: linhas } = ctx.canvas;
  const passo = area * 4;
  const pixels = ctx.getImageData(0, 0, area, linhas),
    d = pixels.data;
  // Estima o fundo por faixa. Preserva tons escuros e áreas saturadas.
  const hist = new Uint32Array(256);
  for (let row = 0; row < linhas; row += 8) {
    const start = row * passo,
      end = Math.min(start + 8 * passo, d.length);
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
}
