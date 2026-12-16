import amostras from "./amostras.json";
import type { DbProduct } from "@/hooks/useSupabaseData";

// Variantes vistas no balcão, sem copiar foto ou etiqueta de outra cor.
// Não existe vínculo com o estoque real.
const variantes = [
  ["MY4246", "C2"],
  ["MY4258", "C2"],
  ["OT7000", "C1"],
  ["59515", "C2"],
  ["VS-36077", "C3"],
];
const extras = variantes.flatMap(([modelo, cor]) => {
  const base = amostras.find(p => p.model === modelo);
  if (!base || amostras.some(p => p.model === modelo && p.classificacao === cor)) return [];
  return [{ ...base, id: "sim-" + modelo + "-" + cor, classificacao: cor,
    color: cor, image_url: "", barcode: "" }];
});
export const catalogoEnsaio = [...amostras, ...extras] as DbProduct[];
