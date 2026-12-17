import {hasVariacoesDuplas,isLenteCategory} from "@/data/accessoryConstants";

// Usar a coluna da variação e a mesma descrição na chave de duplicidade.
export type DetalhesAcessorio = {
  variacaoRosca:string; variacaoComprimento:string; lenteSolarTipo:string; lenteSolarCor:string;
  lenteBase:string; lenteIndice:string; lenteTratamentos:string[]; lenteEsferico:string;
  lenteCilindrico:string; lenteAdicao:string; lenteDiametro:string;
};

export function descricaoVariacao(categoria:string,tipo:string,anterior:string,d:DetalhesAcessorio) {
  let campos:Record<string,string>;
  if(hasVariacoesDuplas(categoria)) {
    campos={"Rosca (mm)":d.variacaoRosca,"Comprimento (mm)":d.variacaoComprimento};
  } else if (isLenteCategory(categoria)) {
    const tratamentos=[...d.lenteTratamentos].sort().join(" + ");
    if(tipo==="Solar") campos={Tipo:d.lenteSolarTipo,Cor:d.lenteSolarCor,Base:d.lenteBase};
    else if(tipo==="Blocos") campos={"Índice":d.lenteIndice,Tratamentos:tratamentos,"Diâmetro":d.lenteDiametro,Base:d.lenteBase};
    else campos={"Índice":d.lenteIndice,Tratamentos:tratamentos,"Esférico":d.lenteEsferico,
      "Cilíndrico":d.lenteCilindrico,"Adição":d.lenteAdicao,"Diâmetro":d.lenteDiametro};
  } else return anterior;
  return Object.entries(campos).filter(([,v])=>v).map(([k,v])=>k+" "+v).join(" · ") || anterior;
}

export function lerVariacao(texto:string):DetalhesAcessorio {
  const partes=texto.split(" · ");
  const valor=(k:string)=>partes.find(s=>s.startsWith(k+" "))?.slice(k.length+1) || "";
  return {
    variacaoRosca:valor("Rosca (mm)"), variacaoComprimento:valor("Comprimento (mm)"),
    lenteSolarTipo:valor("Tipo"),lenteSolarCor:valor("Cor"),lenteBase:valor("Base"),
    lenteIndice:valor("Índice"),lenteTratamentos:valor("Tratamentos").split(" + ").filter(Boolean),
    lenteEsferico:valor("Esférico"),lenteCilindrico:valor("Cilíndrico"),lenteAdicao:valor("Adição"),
    lenteDiametro:valor("Diâmetro"),
  };
}
