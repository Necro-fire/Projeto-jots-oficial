/**
 * Personalização de produto: o cadastro guarda que o item aceita personalização e quanto
 * ela acrescenta por unidade; no PDV, o operador marca em cada venda se vai cobrar.
 * A função `criar_venda` do banco repete esta conta e recusa preço diferente.
 */
export interface ProdutoPersonalizavel {
  retail_price: number | string;
  personalizado?: boolean;
  acrescimo_personalizado?: number | string | null;
}

/** Acréscimo por unidade que o produto permite cobrar (0 quando não aceita personalização). */
export function acrescimoDe(product: ProdutoPersonalizavel): number {
  if (!product.personalizado) return 0;
  const valor = Number(product.acrescimo_personalizado);
  return Number.isFinite(valor) && valor > 0 ? valor : 0;
}

/**
 * Produto com o preço de tabela desta venda. Marcado como personalizado, o acréscimo entra no
 * preço antes dos descontos, então o atacado incide sobre o valor total.
 */
export function comPrecoDaVenda<P extends ProdutoPersonalizavel>(product: P, marcado: boolean): P {
  const acrescimo = marcado ? acrescimoDe(product) : 0;
  if (acrescimo === 0) return product;
  return { ...product, retail_price: Math.round((Number(product.retail_price) + acrescimo) * 100) / 100 };
}
