import { describe, expect, it } from "vitest";
import type { DescontoAtacado } from "@/hooks/useDescontosAtacado";
import {
  alocarDescontos, aplicarRegrasAoPreco, regraAtendeProduto, regrasAplicaveis,
  type ItemDoCarrinho, type ProdutoDoDesconto,
} from "./descontoAtacado";

const regra = (over: Partial<DescontoAtacado>): DescontoAtacado => ({
  id: "r", tipo_desconto: "todos", produto_id: null, categoria: "", quantidade_minima: 1,
  tipo_valor: "percentual", valor_desconto: 10, filial_id: "1", status: "active", created_at: "", ...over,
});
const armacao = (id: string, price: number, over: Partial<ProdutoDoDesconto> = {}): ProdutoDoDesconto =>
  ({ id, retail_price: price, is_acessorio: false, estilo: "Aviador", ...over });
const acessorio = (id: string, price: number): ProdutoDoDesconto =>
  ({ id, retail_price: price, is_acessorio: true, categoria_acessorio: "Estojos" });
const item = (cartId: string, product: ProdutoDoDesconto): ItemDoCarrinho => ({ cartId, product });

describe("aplicarRegrasAoPreco", () => {
  it("uma regra percentual", () => {
    expect(aplicarRegrasAoPreco(100, [regra({ valor_desconto: 10 })])).toBe(90);
  });
  it("segue a ordem escolhida: a mesma dupla dá preços diferentes", () => {
    const fixo = regra({ id: "f", tipo_valor: "fixo", valor_desconto: 5 });
    const perc = regra({ id: "p", valor_desconto: 10 });
    expect(aplicarRegrasAoPreco(100, [perc, fixo])).toBe(85); // 100 -> 90 -> 85
    expect(aplicarRegrasAoPreco(100, [fixo, perc])).toBe(85.5); // 100 -> 95 -> 85,50
  });
  it("dois percentuais compõem (10% e 10% = R$81)", () => {
    expect(aplicarRegrasAoPreco(100, [regra({ id: "a" }), regra({ id: "b" })])).toBe(81);
  });
  it("nunca fica abaixo de zero", () => {
    expect(aplicarRegrasAoPreco(10, [regra({ tipo_valor: "fixo", valor_desconto: 50 })])).toBe(0);
  });
  it("arredonda a centavos", () => {
    expect(aplicarRegrasAoPreco(33.33, [regra({ valor_desconto: 15 })])).toBe(28.33);
  });
});

describe("alocarDescontos", () => {
  const rArm = regra({ id: "arm", tipo_desconto: "todas_armacoes", valor_desconto: 10 });
  const rAcc = regra({ id: "acc", tipo_desconto: "todos_acessorios", tipo_valor: "fixo", valor_desconto: 2 });
  const rTodos = regra({ id: "todos", tipo_desconto: "todos", tipo_valor: "fixo", valor_desconto: 5 });
  const carrinho = [item("1", armacao("a", 100)), item("2", acessorio("b", 20))];

  it("regras de produtos diferentes: cada item recebe a sua", () => {
    const al = alocarDescontos(carrinho, [rArm, rAcc]);
    expect(al.get("1")?.discountedPrice).toBe(90);
    expect(al.get("2")?.discountedPrice).toBe(18);
  });
  it("regras que cobrem o mesmo item acumulam", () => {
    const al = alocarDescontos(carrinho, [rArm, rTodos]);
    expect(al.get("1")?.discountedPrice).toBe(85);
    expect(al.get("1")?.ruleLabel).toBe("Atacado -10% + -R$5.00");
    expect(al.get("2")?.discountedPrice).toBe(15);
  });
  it("a ordem escolhida vale no preço, no rótulo e na lista enviada ao banco", () => {
    const al = alocarDescontos(carrinho, [rTodos, rArm]);
    expect(al.get("1")).toEqual({ discountedPrice: 85.5, ruleLabel: "Atacado -R$5.00 + -10%", regraIds: ["todos", "arm"] });
    expect(al.get("2")?.regraIds).toEqual(["todos"]);
  });
  it("sem regras marcadas ninguém recebe desconto", () => {
    expect(alocarDescontos(carrinho, []).size).toBe(0);
  });
  it("item que nenhuma marcada cobre fica sem desconto", () => {
    const al = alocarDescontos(carrinho, [rAcc]);
    expect(al.has("1")).toBe(false);
    expect(al.get("2")?.discountedPrice).toBe(18);
  });
  it("rótulo de uma regra mantém o formato antigo", () => {
    expect(alocarDescontos(carrinho, [rArm]).get("1")?.ruleLabel).toBe("Atacado -10%");
    expect(alocarDescontos(carrinho, [rAcc]).get("2")?.ruleLabel).toBe("Atacado -R$2.00");
  });
});

describe("regras aplicáveis", () => {
  it("exige a quantidade mínima de itens que casam", () => {
    const r = regra({ tipo_desconto: "todas_armacoes", quantidade_minima: 2 });
    expect(regrasAplicaveis([item("1", armacao("a", 10))], [r])).toHaveLength(0);
    expect(regrasAplicaveis([item("1", armacao("a", 10)), item("2", armacao("b", 10))], [r])).toHaveLength(1);
  });
  it("ignora regra inativa", () => {
    expect(regrasAplicaveis([item("1", armacao("a", 10))], [regra({ status: "inactive" })])).toHaveLength(0);
  });
  it("casamento por estilo, acessório e produto", () => {
    expect(regraAtendeProduto(armacao("a", 1), regra({ tipo_desconto: "armacao_especifica", categoria: "Aviador" }))).toBe(true);
    expect(regraAtendeProduto(armacao("a", 1), regra({ tipo_desconto: "armacao_especifica", categoria: "Redondo" }))).toBe(false);
    expect(regraAtendeProduto(acessorio("b", 1), regra({ tipo_desconto: "acessorio_especifico", categoria: "Estojos" }))).toBe(true);
    expect(regraAtendeProduto(armacao("a", 1), regra({ tipo_desconto: "produto", produto_id: "a" }))).toBe(true);
    expect(regraAtendeProduto(armacao("a", 1), regra({ tipo_desconto: "produto", produto_id: "x" }))).toBe(false);
  });
});
