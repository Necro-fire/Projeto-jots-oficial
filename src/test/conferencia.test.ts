import { it, expect } from "vitest";
import { conferir, estimar } from "../lib/conferencia";
it("prioriza a haste e pede conferência de 54 e 55",()=>{
 const r=conferir("CQ5006 54□17-145 C6","CQ5006 55□17");
 expect(r.campos.lens_size).toBe("54");
 expect(r.campos.classificacao).toBe("C6");
 expect(r.avisos).toEqual(["Olho · haste 54 / lente 55"]);
});
it("completa a leitura e diferencia modelo isolado de ruído",()=>{
 expect(conferir("YT -","MY4246").campos.model).toBe("MY4246");
 expect(conferir("YT -","MY4246 53017").avisos).toHaveLength(3);
});
function simular(rgb:number[],ambas=true){
 const dados=new Uint8ClampedArray(120*90*4).fill(210);
 for(let y=37;y<53;y++)for(let x=18;x<(ambas?100:50);x++)dados.set(rgb,4*(120*y+x));
 return estimar(dados);
}
it("sugere solar para lentes escuras ou amarelas",()=>{
 expect(simular([54,53,51])).toBe("Solar");
 expect(simular([211,196,93])).toBe("Solar");
});
it("distingue claras de casos duvidosos",()=>{
 expect(simular([210,211,213])).toBe("Grau");
 expect(simular([170,170,170])).toBe("");
 expect(simular([61,60,60],false)).toBe("");
});
it("combina apenas como sugestão e preserva medidas e cor do vídeo",()=>{
 const r=conferir("C769 C4 56017-140","JC79 C4");
 expect(r.campos).toEqual({model:"C769",classificacao:"C4",lens_size:"56",bridge_size:"17",temple_size:"140"});
 expect(r.sugestao).toBe("JC769");
 expect(conferir("C769 C4 56017-140","JC79 C3").sugestao).toBe("");
 expect(conferir("JC 769","").campos).toMatchObject({model:"JC769",classificacao:""});
});
