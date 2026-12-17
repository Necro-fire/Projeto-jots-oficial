import type { DbProduct } from "@/hooks/useSupabaseData";
import { lerVariacao } from "./variacaoAcessorio";
import { getVariacoesDuplas } from "@/data/accessoryConstants";

type FichaEtiqueta = Partial<Pick<DbProduct,"model"|"categoria_acessorio"|"tipo_acessorio"|"variacao_acessorio">>;
export function medidasParafuso(rosca:string,comprimento:string) {
  const lista=getVariacoesDuplas("Parafusos")!;
  return lista.valores1.includes(rosca) && lista.valores2.includes(comprimento)
    ? rosca+" X "+comprimento+" MM" : "";
}

export function referenciaAcessorio(p:FichaEtiqueta) {
  const limpar=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase()
    .replace(/[^A-Z0-9 .+_()&:/#-]/g," ").replace(/\s+/g," ").trim();
  const tipo=limpar(p.tipo_acessorio||"");
  const v=p.variacao_acessorio||"";
  if (p.categoria_acessorio==="Parafusos") {
    const d=lerVariacao(v);
    const medidas=medidasParafuso(d.variacaoRosca,d.variacaoComprimento);
    if (medidas) return (tipo && tipo!=="PADRAO" ? tipo.slice(0,6).trim()+" " : "") + medidas;
  }
  return limpar([p.model || p.categoria_acessorio,v && !p.model?.includes(v) && v].filter(Boolean).join(" ")).slice(0,23).trim()||"ACESSORIO";
}
