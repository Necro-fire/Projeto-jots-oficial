import { ESTILOS, GENEROS, TODAS_CORES } from "@/data/productConstants";
import { semAro, type Ficha } from "./cadastroFoto";

export type Vetores = { forma?: number[]; frente?: number[]; lateral?: number[] };
export type Dicas = Partial<Pick<Ficha, "genero" | "formato" | "formatoOlho" | "aro" | "corHaste">>;
export type Aprendizado = { vetores: Vetores; campos: string[] };

export function dicasValidas(valor: unknown): Dicas {
  if (!valor || typeof valor !== "object") return {};
  const dicas: Dicas = {};
  for (const [campo, opcoes] of Object.entries({formato: ESTILOS, formatoOlho: ESTILOS, genero: GENEROS, aro: TODAS_CORES, corHaste: TODAS_CORES})) {
    const v = (valor as Record<string, unknown>)[campo];
    if (typeof v !== "string" || !(opcoes as readonly string[]).includes(v)) continue;
    if (campo==="formatoOlho" && (semAro(v)||v==="Fio de Nylon")) continue;
    dicas[campo as keyof Dicas] = v;
  }
  return dicas;
}

// A IA só recebe características numéricas. A classificação vem do produto salvo.
export function exemplo(f: Ficha, vetores: Vetores, escolhidos: Set<string>): Aprendizado | undefined {
  const campos = Object.keys(dicasValidas(f)).filter(k=>escolhidos.has(k) &&
    (k==="aro" ? vetores.frente && !semAro(f.formato) : k==="corHaste" ? vetores.lateral :
      vetores.forma && (k!=="formatoOlho" || semAro(f.formato))));
  if (!campos.length) return;
  return {vetores, campos};
}
