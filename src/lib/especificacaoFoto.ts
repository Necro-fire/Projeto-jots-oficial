import { CATEGORIAS_IDADE, PONTE_PADRAO, TIPOS_LENTE, CORES_LENTE_CLIPON } from "@/data/productConstants";
import { LENTES_SOLAR_CORES } from "@/data/accessoryConstants";

// A ficha Solar já usa tipo_lente para a cor com acabamento, em texto simples.
const ordenar = (valores: readonly string[]) => Array.from(new Set(valores)).sort((a,b)=>a.localeCompare(b,"pt-BR"));
export const coresClip = ordenar([...CORES_LENTE_CLIPON, ...LENTES_SOLAR_CORES]);
export const opcoesSolar = ordenar([...TIPOS_LENTE, ...coresClip]);

export type CategoriaIdade = typeof CATEGORIAS_IDADE[number];
export type LenteExtra = { tipo: string; cor: string; polarizado?: string; foto?: string };
export const lenteVazia = (): LenteExtra => ({tipo:"", cor:""});
export const limiteLentes = 10;

export function idadePelaLente(valor: string): CategoriaIdade | undefined {
  const mm = Number(valor);
  if (!Number.isInteger(mm) || mm < 30 || mm > 79 || mm === 50) return;
  return mm < 50 ? "Infantil" : "Adulto";
}

// Fichas anteriores podem ter só tipo e cor. Nunca inferir polarização pela foto.
export function lerLentesClip(texto?: string | null): LenteExtra[] {
  if (!texto?.trimStart().startsWith("[")) return [];
  try {
    const lista = JSON.parse(texto);
    if (Array.isArray(lista) && lista.every(l => l && typeof l === "object" && !Array.isArray(l))) {
      return lista.map(l => ({
        tipo: typeof l.tipo === "string" ? l.tipo : "",
        cor: typeof l.cor === "string" ? l.cor : "",
        ...(l.polarizado === "Sim" || l.polarizado === "Não" ? {polarizado:l.polarizado} : {}),
      }));
    }
  } catch { /* Texto legado em vez de lista. */ }
  return [];
}

// Só características no banco. As fotos opcionais são incorporadas à montagem.
export function dadosLentes(lentes: LenteExtra[], edicao = false) {
  if (!lentes.length || lentes.length > limiteLentes ||
      lentes.some(l => (l.polarizado && !["Sim","Não"].includes(l.polarizado)) ||
        (!edicao && ((l.tipo && !TIPOS_LENTE.some(t=>t===l.tipo)) || (l.cor && !coresClip.includes(l.cor))))))
    throw Error("Confira as lentes do clip-on.");
  return JSON.stringify(lentes.map(({tipo,cor,polarizado})=>({tipo,cor,...(polarizado ? {polarizado} : {})})));
}

export function camposDaLente(categoria: string, tipo = "", polarizado = "", extras?: LenteExtra[], edicao = false) {
  if (categoria === "Solar") {
    if (!edicao && ((tipo && !opcoesSolar.includes(tipo)) || (polarizado && !["Sim","Não"].includes(polarizado))))
      throw Error("Confira a cor e a polarização da lente solar.");
    return {tipo_lente: tipo, polarizado};
  }
  return {
    tipo_lente: categoria === "Clip-on" ? dadosLentes(extras || [], edicao) : "",
    polarizado: "",
  };
}

export const padroesArmacao = { tipoHaste:"Comum", ponteArmacao:PONTE_PADRAO };
