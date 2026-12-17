import { expect, it } from "vitest";
import { alturaNoVisor, alturaVista, enquadrar, larguraVista } from "../lib/enquadramento";

it("o centro e as duas extremidades do guia ficam na foto, em todos os zooms", () => {
  for (const w of [1440,960,720]) {
    for (const lateral of [false,true]) {
      const [x,y,largura,altura]=enquadrar(w, w*.75, lateral);
      expect(x).toBe(0);
      expect(largura).toBe(larguraVista);
      expect(y+altura/2).toBeCloseTo(alturaVista/2);
      const margem=(100-alturaNoVisor)/200;
      expect(y+altura*margem).toBeCloseTo(0);
      expect(y+altura*(1-margem)).toBeCloseTo(alturaVista);
    }
  }
});

it("preserva proporções da galeria e limita o ajuste às bordas da foto",()=>{
  expect(enquadrar(1120,400,false)).toEqual([0,60,1120,400]);
  expect(enquadrar(1120,840,false,0)[1]).toBe(0);
  expect(enquadrar(1120,840,true,100)[1]).toBe(-320);
  expect(enquadrar(520,1040,true,50,true)).toEqual([430,0,260,520]);
  expect(enquadrar(1120,2000,true)[1]).toBeCloseTo(-960);
});
