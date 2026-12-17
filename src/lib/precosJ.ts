import type { Ficha } from "./cadastroFoto";
export const faixas = ["Basic", "Premium", "Gold", "Promocional"] as const;
export type Faixa = (typeof faixas)[number];
export type Precos = Record<Faixa, number>;
export const inicial: Precos = {
  Basic: 48,
  Premium: 65,
  Gold: 80,
  Promocional: 38,
};
export function venda(faixa: Faixa) {
  const retail_price = inicial[faixa];
  return { retail_price, wholesale_price: retail_price - 10 };
}
export function resumo(faixa: Faixa) {
  const p = venda(faixa);
  return (
    "Venda " +
    dinheiro(p.retail_price) +
    " · Atacado " +
    dinheiro(p.wholesale_price)
  );
}
export function dinheiro(n?: number) {
  return n
    ? n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
    : "A definir";
}
export function valor(txt: string) {
  if (!/^\d{1,7}([.,]\d{1,2})?$/.test(txt.trim())) return 0;
  return Number(txt.trim().replace(",", "."));
}
export function lote(
  lista: Ficha[],
  faixa: Faixa,
  ids: string[],
  custo: number,
) {
  if (
    !custo ||
    valor(String(custo)) !== custo ||
    !ids.length ||
    new Set(ids).size !== ids.length
  )
    throw Error("Valor ou seleção inválida");
  const itens = lista.filter(
    (f) => ids.includes(f.id) && f.faixa === faixa && !f.custo,
  );
  if (itens.length !== ids.length) throw Error("Seleção desatualizada");
  return itens.map((f) => ({ ...f, custo }));
}

// Os valores vêm das colunas identificadas. Nunca procurar um preço nos dois lados.
export function linhaPeloVarejo(varejo?:number) {
  return faixas.find(f => inicial[f] === varejo);
}
export function linhaPeloPar(p:Pick<Ficha,"retail_price"|"wholesale_price">) {
  const linha = linhaPeloVarejo(p.retail_price);
  return linha && venda(linha).wholesale_price === p.wholesale_price ? linha : undefined;
}
export type Definicao = {
  id:string; varejo:number|null; atacado:number|null; linha:Faixa; foto:string|null;
};
export function definicao(p:Ficha,linha:Faixa):Definicao {
  return {id:p.id, varejo:p.retail_price??null, atacado:p.wholesale_price??null, linha, foto:p.frente||null};
}
