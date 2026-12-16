import { afterEach, expect, it, vi } from "vitest";
import { analisarAparencia } from "@/lib/aparencia";
import { ajustarTela } from "@/hooks/useTelaMovel";
import { interpretar } from "@/lib/cadastroFoto";
import { faixaSemReflexo } from "@/lib/faixa";

afterEach(()=>vi.unstubAllGlobals());

it("lê inscrição da BR7760 e preserva a parte anterior a medidas ilegíveis",()=>{
  expect(interpretar("BR7760 C4 52018-140")).toEqual({
    model:"BR7760",classificacao:"C4",lens_size:"52",bridge_size:"18",temple_size:"140"
  });
  expect(interpretar("BR7760 C4 52?1?-???")).toEqual({
    model:"BR7760",classificacao:"C4",lens_size:"",bridge_size:"",temple_size:""
  });
});

it("não toma o fio da haste por uma inscrição",()=>{
  const pixels = new Uint8ClampedArray(888*176*4).fill(40);
  pixels.fill(170,888*4*80,888*4*86);
  expect(faixaSemReflexo(pixels,888,176,2)).toBeUndefined();
  for(let x=240;x<620;x+=32)for(let y=76;y<109;y++)for(let j=0;j<6;j++)
    pixels.fill(220,4*(y*888+x+j),4*(y*888+x+j+1));
  expect(faixaSemReflexo(pixels,888,176,2)?.width).toBeGreaterThan(350);
});

it("mede as bordas e lê a cor da lateral separada da frente",()=>{
  const p=new Uint8ClampedArray(320*240*4).fill(255);
  expect(analisarAparencia(p,"frente")).toEqual({});
  for(let y=78;y<156;y++)for(let j=0;j<5;j++){
    const x=38+Math.floor((y-78)*.4)+j;
    for(const col of [x,319-x])p.set([38,57,138,255],4*(320*y+col));
  }
  expect(analisarAparencia(p,"frente")).toEqual({formato:"Gatinho",aro:"Azul"});
  p.fill(255);
  for(let y=109;y<118;y++)for(let x=204;x<270;x++)p.set([21,22,22,255],4*(320*y+x));
  expect(analisarAparencia(p,"lateral")).toEqual({corHaste:"Preto"});
});

it("retorna as abas ao rodapé depois do teclado sem rolar a ficha ou interferir no zoom",()=>{
  const el=document.createElement("div"), main=document.createElement("main");
  el.append(main);
  main.scrollTop=630;
  const v={height:490,offsetTop:155,scale:1};
  const voltar=vi.fn();
  vi.stubGlobal("matchMedia",()=>({matches:true}));
  vi.stubGlobal("innerHeight",820);
  vi.stubGlobal("visualViewport",v);
  vi.stubGlobal("scrollTo",voltar);
  vi.stubGlobal("scrollY",155);
  ajustarTela(el);
  expect(el.dataset.teclado).toBe("aberto");
  expect(el.style.getPropertyValue("--altura-visivel")).toBe("490px");
  expect(voltar).not.toHaveBeenCalled();
  v.height=820;
  ajustarTela(el);
  expect(voltar).toHaveBeenCalledWith(0,0);
  expect(el.style.getPropertyValue("--altura-visivel")).toBe("820px");
  expect(el.style.getPropertyValue("--topo-visivel")).toBe("0px");
  expect(el.dataset.teclado).toBeUndefined();
  expect(main.scrollTop).toBe(630);
  v.scale=2;
  ajustarTela(el);
  expect(voltar).toHaveBeenCalledTimes(1);
  expect(el.style.getPropertyValue("--altura-visivel")).toBe("");
});

it("acompanha o começo curvo da referência sem perder a primeira letra",()=>{
  const p=new Uint8ClampedArray(888*176*4).fill(24);
  const centros=[97,90,84,80,77,75,75,75,76,76,76,76,76,76];
  centros.forEach((cy,j)=>{
    for(let y=cy-15;y<=cy+15;y++)for(let x=140+j*23;x<150+j*23;x++){
      const i=4*(y*888+x);
      p.fill(210,i,i+4);
    }
  });
  const rec=faixaSemReflexo(p,888,176,2,true)!;
  expect(rec.width).toBeGreaterThanOrEqual(23*13+10+32);
  const linha=Math.floor(rec.height/2)*rec.width;
  expect(rec.gray[linha+26]).toBeLessThan(100);
  expect(rec.gray[linha+26+23*13]).toBeLessThan(100);
  expect(interpretar("FD86016 57017-142 C6")).toEqual({
    model:"FD86016",classificacao:"C6",lens_size:"57",bridge_size:"17",temple_size:"142"
  });
});

it("reconhece reflexos dourados junto à dobradiça sem confundir o fundo bege",()=>{
  const p=new Uint8ClampedArray(320*240*4).fill(255);
  for(let x=0;x<320*240;x++)p.set([210,191,177,255],x*4);
  expect(analisarAparencia(p,"lateral").corHaste).toBeUndefined();
  for(let x=190;x<211;x++){
    for(let y=111;y<114;y++)p.set([72,66,61,255],4*(320*y+x));
    p.set([195,172,156,255],4*(320*114+x));
  }
  expect(analisarAparencia(p,"lateral").corHaste).toBe("Dourado");
});
