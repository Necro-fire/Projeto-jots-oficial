import { describe, expect, it } from "vitest";
import { acrescimoDe, comPrecoDaVenda } from "./personalizacao";
import { aplicarRegrasAoPreco } from "./descontoAtacado";
import { isPersonalizavel } from "@/data/accessoryConstants";
import type { DescontoAtacado } from "@/hooks/useDescontosAtacado";

const estojo = { retail_price: 10, personalizado: true, acrescimo_personalizado: 2 };

describe("preço da personalização", () => {
  it("soma o acréscimo só quando a venda é marcada", () => {
    expect(comPrecoDaVenda(estojo, true).retail_price).toBe(12);
    expect(comPrecoDaVenda(estojo, false).retail_price).toBe(10);
    expect(estojo.retail_price).toBe(10); // o produto original não muda
  });

  it("ignora a marca em produto que não aceita personalização", () => {
    expect(comPrecoDaVenda({ ...estojo, personalizado: false }, true).retail_price).toBe(10);
    expect(acrescimoDe({ retail_price: 10 })).toBe(0); // banco ainda sem as colunas
    expect(acrescimoDe({ ...estojo, acrescimo_personalizado: 0 })).toBe(0);
  });

  it("o atacado incide sobre o valor total", () => {
    const dezPorCento = { id: "r", tipo_valor: "percentual", valor_desconto: 10 } as DescontoAtacado;
    expect(aplicarRegrasAoPreco(Number(comPrecoDaVenda(estojo, true).retail_price), [dezPorCento])).toBe(10.8);
  });

  it("não deixa resíduo de centavos", () => {
    expect(comPrecoDaVenda({ ...estojo, retail_price: "0.10", acrescimo_personalizado: "0.20" }, true).retail_price).toBe(0.3);
  });
});

describe("onde a opção aparece", () => {
  it("em qualquer estojo e nos tipos personalizados de canetas e sacolas", () => {
    expect(isPersonalizavel("Estojos", "Couro")).toBe(true);
    expect(isPersonalizavel("Estojos")).toBe(true);
    expect(isPersonalizavel("Canetas", "Caneta Metal Personalizada")).toBe(true);
    expect(isPersonalizavel("Sacolas", "TNT Personalizado")).toBe(true);
  });

  it("não nos demais itens", () => {
    expect(isPersonalizavel("Canetas", "Caneta Metal")).toBe(false);
    expect(isPersonalizavel("Sacolas", "Papel")).toBe(false);
    expect(isPersonalizavel("Cordão", "Adulto")).toBe(false);
  });
});
