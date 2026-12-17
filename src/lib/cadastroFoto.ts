import type { CategoriaIdade, LenteExtra } from "./especificacaoFoto";
import type {Faixa} from "./precosJ";
import { faixaSemReflexo } from "./faixa";
import { alinhar, contraste } from "./alinhar";
import { separarMedidas } from "./separadorMedidas";
import { usarLeitor } from "./ocrCadastro";
import { realcar } from "./optica";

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
  opcoes?: { signal: AbortSignal; lente: boolean; parcial?: (texto: string) => void },
) {
  return usarLeitor(opcoes?.signal, worker => reconhecer(worker, img, centro, opcoes));
}

async function reconhecer(
  worker: import("tesseract.js").Worker, img: HTMLImageElement,
  centro: number | undefined, opcoes: Parameters<typeof lerFoto>[2],
) {
  const w = 888,
    h = 176;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const altura = (img.naturalHeight * w) / img.naturalWidth;
  const signal = opcoes?.signal;
  let auxiliar: HTMLCanvasElement | undefined;
  let reta: HTMLCanvasElement | undefined;
  function liberar() {
    c.width = c.height = 1;
    if (auxiliar) auxiliar.width = auxiliar.height = 1;
    if (reta) reta.width = reta.height = 1;
  }
  signal?.addEventListener("abort", liberar, {once:true});
  let melhor = "", pontos = -1;
  const votos = new Map<string, {quantidade:number; confianca:number}>();
  async function avaliar(quadro:HTMLCanvasElement) {
    if (signal?.aborted) return true;
    auxiliar = quadro;
    const { data } = await worker.recognize(quadro);
    if (quadro !== c && quadro !== reta) quadro.width = quadro.height = 1;
    auxiliar = undefined;
    if (signal?.aborted) return true;
    const texto = data.text.trim()
      .replace(/^100\s*%?\s*NYLON\s*/i, "")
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
      if (r.model && campos.length >= 3 && confianca >= 80) opcoes?.parcial?.(texto);
    }
    const completa = opcoes?.lente ? r.model && r.lens_size && r.bridge_size && r.temple_size : campos.length === 5;
    return !!completa && vezes >= 2 && confianca >= 70 && nota === pontos;
  }
  function recortar(y:number) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, h / 2 - y * altura, w, altura);
  }
  try {
    recortar(centro ?? .5);
    const pixels = ctx.getImageData(0,0,w,h).data;
    const semQuadrado = separarMedidas(pixels,w,h);
    if (semQuadrado) {
      await avaliar(semQuadrado(0));
      if (signal?.aborted || await avaliar(semQuadrado(.12))) return melhor;
    }
    if (opcoes?.lente) {
      // A segunda linha, abaixo de "100% NYLON", costuma ter impressão escura.
      if (await avaliar(c)) return melhor;
      if (interpretar(melhor).model && await avaliar(realcar(c, false, false, true))) return melhor;
      const linha = document.createElement("canvas");
      linha.width = w;
      linha.height = h / 2;
      linha.getContext("2d")!.drawImage(c, 0, -h / 2);
      if (await avaliar(linha)) return melhor;
    }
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
    reta = alinhar(img, centro);
    if (reta) {
      // Produzir só a próxima variação, liberando cada imagem antes de criar outra.
      if (await avaliar(reta)) return melhor;
      if (await avaliar(contraste(reta, 45))) return melhor;
      if (await avaliar(contraste(reta, 110))) return melhor;
      if (await avaliar(realcar(reta, true, false))) return melhor;
      if (await avaliar(realcar(reta, false, false, true))) return melhor;
      const curva = realcar(reta, true, false, true, true);
      if (curva && await avaliar(curva)) return melhor;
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
      if (await avaliar(corte || realcar(c, false, false, true))) return melhor;
      if (centro !== undefined && (await avaliar(c) || await avaliar(realcar(c, true, false)))) return melhor;
    }
    return melhor;
  } finally {
    signal?.removeEventListener("abort", liberar);
    liberar();
  }
}
export type Ficha = typeof vazio & {
  faixa?:Faixa; retail_price?:number; wholesale_price?:number; custo?:number;
  lente?: string; textoLente?: string; tipoManual?: boolean; sugestaoTipo?: string;
  lateral?: string; fotoDupla?: string;
  marca?: "J";
  material?: string;
  categoriaIdade?: CategoriaIdade;
  materialHaste?: string;
  tipoHaste?: string;
  ponteArmacao?: string;
  tipoLente?: string;
  polarizado?: string;
  lentesExtras?: LenteExtra[];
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
export async function fotoLocal(file: File, limite = 2400) {
  const url = URL.createObjectURL(file);
  const c = document.createElement("canvas");
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const fator = Math.min(
      1,
      limite / Math.max(img.naturalWidth, img.naturalHeight),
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
    c.width = c.height = 1;
    URL.revokeObjectURL(url);
  }
}

export function sugestoes(lista: Ficha[], f: Ficha) {
  const modelo=normalizar(f.model);
  if (!modelo || !/^C[0-9]{1,3}$/.test(f.classificacao)) return {};
  const iguais = lista.filter(
    (p) =>
      /^C[0-9]{1,3}$/.test(p.classificacao) && p.classificacao!==f.classificacao &&
      (p.tipo==="Grau" || p.tipo==="Solar" || (f.tipo==="Clip-on" && p.tipo==="Clip-on")) && (!f.tipo || f.tipo===p.tipo) &&
      p.id !== f.id &&
      normalizar(p.model) === modelo,
  );
  const dados: Partial<Ficha> = {};
  for (const k of [
    "tipo",
    "material",
    "materialHaste",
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
