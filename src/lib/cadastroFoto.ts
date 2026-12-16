import type {Faixa} from "./precosJ";
import { faixaSemReflexo } from "./faixa";
import { alinhar, contraste } from "./alinhar";
import { iniciarOCR, realcar } from "./optica";

export const vazio = {
  model: "",
  classificacao: "",
  lens_size: "",
  bridge_size: "",
  temple_size: "",
};
export const normalizar = (v: string) => v.toUpperCase().replace(/[\s-]/g, "");
export function interpretar(texto: string) {
  const linha = texto
    .trim()
    .toUpperCase()
    .replace(/[–—]/g, "-")
    .replace(/\s+CE?\s*$/, "")
    .trim();
  if (/^[A-Z]{2,5}\s*\d{3,6}$/.test(linha))
    return { ...vazio, model: normalizar(linha) };
  const cor = linha.match(/C\s*-?\s*(\d{1,3})$/);
  const base = linha.slice(0, cor?.index ?? linha.length).trim();
  const medidas =
    base.match(
      /^([A-Z0-9][A-Z0-9 -]{1,23}?)\s*([3-7]\d)\s*[□▢◻◽▫▯口0OQD-]?\s*([12]\d|0[6-9]|30)\s*-?\s*(1[0-6]\d)$/,
    ) ||
    base.match(
      /^([A-Z0-9][A-Z0-9 -]{1,23}?)\s*([3-7]\d)\s*[□▢◻◽▫▯口0OQD]\s*([12]\d|0[6-9]|30)$/,
    );
  const result = { ...vazio, classificacao: cor ? "C" + cor[1] : "" };
  if (
    medidas &&
    /\d/.test(medidas[1]) &&
    !/\s\d{1,2}$/.test(medidas[1].trim())
  ) {
    const [, modelo, lens_size, bridge_size, temple_size = ""] = medidas;
    const antes = !cor && modelo.trim().match(/^(.+\d)\s*C\s*-?\s*(\d{1,3})$/);
    const ref = (antes ? antes[1] : modelo)
      .replace(/\s/g, "")
      .replace(/^TR90(?=[A-Z])/, "TR90 ");
    return {
      ...result,
      model: ref,
      classificacao: antes ? "C" + antes[2] : result.classificacao,
      lens_size,
      bridge_size,
      temple_size,
    };
  }
  if (
    cor &&
    /^[A-Z0-9-]{3,10}$/.test(base) &&
    /\d/.test(base) &&
    !/\d{7}/.test(base)
  )
    result.model = base;
  // A referência e a cor ainda podem estar legíveis antes de medidas incompletas.
  if (!cor) {
    const inicio = linha.match(/^((?:TR90\s+)?[A-Z]{0,5}\d{3,6})\s+C\s*-?(\d{1,3})(?:\s|$)/);
    if (inicio) {
      result.model = inicio[1].replace(/\s+/g," ");
      result.classificacao = "C"+inicio[2];
    }
  }
  return result;
}

export async function lerFoto(
  img: HTMLImageElement,
  centro: number | undefined,
) {
  const w = 888,
    h = 176;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const altura = (img.naturalHeight * w) / img.naturalWidth;
  const worker = await iniciarOCR();
  let melhor = "", pontos = -1;
  const votos = new Map<string, {quantidade:number; confianca:number}>();
  async function avaliar(quadro:HTMLCanvasElement) {
    const { data } = await worker.recognize(quadro);
    const texto = data.text.trim()
      .replace(/^[A-Z] (?=[A-Z]{2}\d)/, "")
      .replace(/(C\d+) \d$/, "$1");
    if (!texto) return false;
    const r = interpretar(texto);
    const campos = Object.values(r).filter(Boolean);
    const chave = JSON.stringify(r);
    const anterior = votos.get(chave);
    const vezes = (anterior?.quantidade || 0)+1;
    const confianca = Math.max(anterior?.confianca || 0,data.confidence);
    votos.set(chave,{quantidade:vezes,confianca});
    const nota = campos.length*130 + confianca + Math.min(2,vezes-1)*12
      - (/[0-9][A-Z][0-9]/.test(r.model.replace(/^TR90 /, "")) ? 6 : 0);
    if (nota > pontos) {
      melhor = texto;
      pontos = nota;
    }
    return campos.length === 5 && vezes >= 2 && confianca >= 70 && nota === pontos;
  }
  function recortar(y:number) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, h / 2 - y * altura, w, altura);
  }
  try {
    recortar(centro ?? .5);
    const pixels = ctx.getImageData(0,0,w,h).data;
    // A tinta branca se destaca mais no azul quando o reflexo é amarelado.
    for (const [canal,curto] of [[2,false],[2,true],[1,true],[1,false]] as const) {
      const rec = faixaSemReflexo(pixels,w,h,canal,curto);
      if (!rec) continue;
      const out = document.createElement("canvas");
      out.width = rec.width;
      out.height = rec.height;
      const g = out.getContext("2d")!;
      const im = g.createImageData(out.width,out.height);
      rec.gray.forEach((v,i)=>{
        im.data[4*i] = im.data[4*i+1] = im.data[4*i+2] = v;
        im.data[4*i+3] = 255;
      });
      g.putImageData(im,0,0);
      if (await avaliar(out)) return melhor;
    }
    const reta = alinhar(img, centro);
    if (reta) {
      for (const quadro of [
        reta,
        contraste(reta, 45),
        contraste(reta, 110),
        realcar(reta, true, false),
        realcar(reta, false, false, true),
        realcar(reta, true, false, true, true),
      ]) {
        if (quadro && await avaliar(quadro)) return melhor;
      }
      const dados = interpretar(melhor);
      if (dados.model && dados.classificacao && dados.temple_size) return melhor;
    }
    const linhas =
      centro === undefined
        ? [0.5, 0.61, 0.39, 0.72, 0.28, 0.83, 0.17, 0.94, 0.06]
        : [centro];
    for (const y of linhas) {
      recortar(y);
      const corte = realcar(c, true, false, true, true);
      if (!corte && centro === undefined && y !== 0.5) continue;
      for (const quadro of [
        corte || realcar(c, false, false, true),
        ...(centro !== undefined ? [c, realcar(c, true, false)] : []),
      ]) {
        if (await avaliar(quadro)) return melhor;
      }
    }
    return melhor;
  } finally {
    await worker.terminate();
  }
}
export type Ficha = typeof vazio & {
  faixa?:Faixa; retail_price?:number; wholesale_price?:number; custo?:number;
  lente?: string; textoLente?: string; tipoManual?: boolean; sugestaoTipo?: string;
  lateral?: string; fotoDupla?: string;
  marca?: "J";
  material?: string;
  formato?: string;
  formatoOlho?: string;
  genero?: string;
  tipo?: string;
  frente: string;
  haste: string;
  aro: string;
  corHaste: string;
  qtd: string;
  texto: string;
  id: string;
};
export async function fotoLocal(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement("canvas");
    const fator = Math.min(
      1,
      2400 / Math.max(img.naturalWidth, img.naturalHeight),
    );
    c.width = Math.round(img.naturalWidth * fator);
    c.height = Math.round(img.naturalHeight * fator);
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const foto = c.toDataURL("image/jpeg", 0.94);
    if (foto.length < 100) throw Error();
    return foto;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function sugestoes(lista: Ficha[], f: Ficha) {
  const iguais = lista.filter(
    (p) =>
      p.marca === "J" &&
      p.id !== f.id &&
      normalizar(p.model) === normalizar(f.model),
  );
  const dados: Partial<Ficha> = {};
  for (const k of [
    "tipo",
    "material",
    "formato",
    "genero",
    "lens_size",
    "bridge_size",
    "temple_size",
  ] as const) {
    const valores = new Set(iguais.map((p) => p[k]).filter(Boolean));
    if (!f[k] && valores.size === 1) dados[k] = [...valores][0];
  }
  const montagem = f.formato || dados.formato;
  if (semAro(montagem) && !f.formatoOlho) {
    const olhos = new Set(iguais.filter(p=>p.formato===montagem).map(p=>p.formatoOlho).filter(Boolean));
    if (olhos.size===1) dados.formatoOlho=[...olhos][0];
  }
  return dados;
}

export function semAro(formato?: string) {
  return !!formato?.startsWith("Parafusada");
}
export function ajustarMontagem(f: Ficha): Ficha {
  return semAro(f.formato) ? {...f, aro:""} : {...f, formatoOlho:""};
}
