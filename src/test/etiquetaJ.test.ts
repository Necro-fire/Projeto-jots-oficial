import { expect, it } from "vitest";
import { paginas,svgEtiqueta } from "@/lib/etiquetaJ";
const p={modelo:"LH78016",cor:"C1",barcode:"100005496",quantidade:1};
it("usa as barras aprovadas, em pontos inteiros, e preserva repetidas na ordem",()=>{
  const doc=new DOMParser().parseFromString(svgEtiqueta(p),"image/svg+xml");
  const barras=Array.from(doc.querySelectorAll("rect"));
  expect(barras[0].getAttribute("x")).toBe("536");
  expect(barras[barras.length-1]?.getAttribute("x")).toBe("734");
  expect(barras.length).toBe(28);
  const outro={...p,barcode:"100005497",quantidade:2};
  const lote=paginas([p,outro,p]);
  expect(lote.match(/<section>/g)?.length).toBe(4);
  expect(lote).toBe(paginas([p])+paginas([outro])+paginas([p]));
  expect(()=>paginas([{...p,quantidade:0}])).toThrow();
  expect(()=>svgEtiqueta({...p,modelo:"<script>"})).toThrow();
});

it("aguarda o retorno da janela de impressão e preserva o número de páginas",async()=>{
  const {despacharNaElgin}=await import("@/lib/etiquetaJ");
  const frames:HTMLIFrameElement[]=[];
  const append=document.body.append.bind(document.body);
  const {vi}=await import("vitest");
  const spy=vi.spyOn(document.body,"append").mockImplementation((...nodes)=>{
    append(...nodes);
    for(const n of nodes){
      if(n instanceof HTMLIFrameElement){
        frames.push(n);
        n.contentWindow!.print=vi.fn();
      }
    }
  });
  try{
    const feito=vi.fn();
    const envio=despacharNaElgin([{...p,quantidade:2}]).then(feito);
    const f=frames[0];
    expect(f.contentWindow!.print).toHaveBeenCalledTimes(1);
    expect(f.contentDocument!.querySelectorAll("section")).toHaveLength(2);
    await Promise.resolve();
    expect(feito).not.toHaveBeenCalled();
    f.contentWindow!.dispatchEvent(new Event("afterprint"));
    await envio;
    expect(feito).toHaveBeenCalledTimes(1);
  }finally{
    spy.mockRestore();frames.forEach(f=>f.remove());
  }
});
