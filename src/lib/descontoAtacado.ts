import type { DescontoAtacado } from "@/hooks/useDescontosAtacado";

/** Campos do produto que as regras de atacado leem. */
export interface ProdutoDoDesconto {
  id: string;
  retail_price: number | string;
  is_acessorio?: boolean;
  estilo?: string;
  subcategoria_acessorio?: string;
  categoria_acessorio?: string;
}

export interface ItemDoCarrinho<P extends ProdutoDoDesconto = ProdutoDoDesconto> {
  cartId: string;
  product: P;
}

export interface AlocacaoDesconto {
  discountedPrice: number;
  ruleLabel: string;
  /** Regras aplicadas ao item, na ordem; o banco refaz a conta com esta lista. */
  regraIds: string[];
}

const centavos = (v: number) => Math.round(v * 100) / 100;

/** A regra vale para este produto? */
export function regraAtendeProduto(product: ProdutoDoDesconto, rule: DescontoAtacado): boolean {
  switch (rule.tipo_desconto) {
    case "todos": return true;
    case "todas_armacoes": return !product.is_acessorio;
    case "todos_acessorios": return !!product.is_acessorio;
    case "armacao_especifica": return !product.is_acessorio && product.estilo === rule.categoria;
    case "acessorio_especifico":
      return !!product.is_acessorio
        && (product.subcategoria_acessorio === rule.categoria || product.categoria_acessorio === rule.categoria);
    case "produto": return !!rule.produto_id && product.id === rule.produto_id;
    default: return false;
  }
}

/** Regras ativas cujo carrinho tem itens suficientes (quantidade mínima) que casam com elas. */
export function regrasAplicaveis(items: ItemDoCarrinho[], rules: DescontoAtacado[]): DescontoAtacado[] {
  return rules.filter(rule => {
    if (rule.status !== "active") return false;
    const qtd = items.filter(i => regraAtendeProduto(i.product, rule)).length;
    return qtd >= rule.quantidade_minima;
  });
}

const textoDaRegra = (r: DescontoAtacado) =>
  r.tipo_valor === "percentual" ? `-${r.valor_desconto}%` : `-R$${r.valor_desconto.toFixed(2).replace(".",",")}`;

/**
 * Aplica as regras sobre um preço, na ordem da lista (a ordem em que o usuário as escolheu).
 * Nunca fica abaixo de zero; arredonda a centavos a cada passo.
 * A função `criar_venda` do banco repete esta conta.
 */
export function aplicarRegrasAoPreco(preco: number, rules: DescontoAtacado[]): number {
  let atual = centavos(preco);
  for (const r of rules) {
    atual = r.tipo_valor === "percentual"
      ? atual * (1 - r.valor_desconto / 100)
      : atual - r.valor_desconto;
    atual = Math.max(0, centavos(atual));
  }
  return atual;
}

/**
 * Preço com desconto de cada item do carrinho. Cada regra marcada vale para todos os itens que ela cobre
 * e, quando mais de uma cobre o mesmo item, os descontos se acumulam na ordem de `selecionadas`.
 * Itens que nenhuma regra marcada cobre ficam fora do resultado (sem desconto).
 */
export function alocarDescontos(items: ItemDoCarrinho[], selecionadas: DescontoAtacado[]): Map<string, AlocacaoDesconto> {
  const alocacao = new Map<string, AlocacaoDesconto>();
  for (const item of items) {
    const regras = selecionadas.filter(r => regraAtendeProduto(item.product, r));
    if (regras.length === 0) continue;
    alocacao.set(item.cartId, {
      discountedPrice: aplicarRegrasAoPreco(Number(item.product.retail_price), regras),
      ruleLabel: `Atacado ${regras.map(textoDaRegra).join(" + ")}`,
      regraIds: regras.map(r => r.id),
    });
  }
  return alocacao;
}
