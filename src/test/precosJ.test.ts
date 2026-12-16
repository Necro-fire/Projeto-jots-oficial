import { expect, it } from "vitest";
import { valor, lote } from "../lib/precosJ";
import { vitrine } from "../lib/vitrine";
import type { Ficha } from "../lib/cadastroFoto";
const f = {
  id: "1",
  model: "AB12",
  classificacao: "C1",
  faixa: "Premium",
  retail_price: 65,
  marca: "J",
  haste: "a",
  frente: "b",
  lateral: "c",
} as Ficha;
const lista = [
  f,
  { ...f, id: "2" },
  { ...f, id: "3", custo: 20 },
  { ...f, id: "4", faixa: "Gold" as const },
];
it("limita o custo à seleção pendente da linha", () => {
  expect(valor("12,50")).toBe(12.5);
  expect(valor("12,501")).toBe(0);
  expect(lote(lista, "Premium", ["1"], 12)).toHaveLength(1);
  expect(lote(lista, "Premium", ["1", "2"], 12).map((p) => p.custo)).toEqual([
    12, 12,
  ]);
  for (const id of ["3", "4", "5"])
    expect(() => lote(lista, "Premium", ["1", id], 14)).toThrow();
  expect(f.custo).toBeUndefined();
});
import { faixas, venda } from "../lib/precosJ";
it.each(faixas)("exporta %s no título sem preços nem custo", (faixa) => {
  const v = vitrine({ ...f, faixa, ...venda(faixa), custo: 22 });
  expect(v).toEqual({
    titulo: "AB12 · C1 · " + faixa, info: "", medidas: "", fotos: ["b","c"]
  });
});
it("não infere a linha de uma ficha antiga pelo preço",()=>{
  expect(vitrine({...f,faixa:undefined})?.titulo).toBe("AB12 · C1");
});
it("aplica dez reais de desconto por unidade em todas as linhas", () => {
  expect(faixas.map((f) => Object.values(venda(f)))).toEqual([
    [48, 38],
    [65, 55],
    [80, 70],
    [38, 28],
  ]);
});
