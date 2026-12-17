import {it,expect} from "vitest";
import {linhaPeloPar,linhaPeloVarejo} from "../lib/precosJ";
it.each([[28,38,"Promocional"],[38,48,"Basic"],[55,65,"Premium"],[70,80,"Gold"]] as const)(
  "atacado %i e varejo %i identificam %s",(wholesale_price,retail_price,linha)=>{
    expect(linhaPeloPar({wholesale_price,retail_price})).toBe(linha);
    expect(linhaPeloVarejo(retail_price)).toBe(linha);
  });
it.each([[38,38],[38,0],[28,48],[0,38],[37.99,48],[55,65.01],[48,38],[undefined,38],[38,undefined]])(
  "exclui par incompleto ou divergente %s e %s",(wholesale_price,retail_price)=>{
    expect(linhaPeloPar({wholesale_price,retail_price})).toBeUndefined();
  });
