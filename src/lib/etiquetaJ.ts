import JsBarcode from "jsbarcode";
import { glifos, logo, padroes } from "./vetoresEtiqueta";

export type EtiquetaJ = {modelo:string; cor?:string|null; barcode:string; quantidade:number};

function linha(texto:string, centro:number) {
  const letras=Array.from(texto.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase());
  if(letras.some(c=>!glifos[c])) throw Error("Confira os caracteres da referência.");
  const largura=letras.reduce((t,c)=>t+glifos[c][0],0)-130;
  const escala=Math.min(18/1410,216/largura);
  let x=centro-largura*escala/2;
  return letras.map(c=>{
    const [avanco,d]=glifos[c];
    const path=d ? `<path transform="translate(${x.toFixed(3)} 67) scale(${escala} -${escala})" d="${d}"/>` : "";
    x+=avanco*escala;
    return path;
  }).join("");
}

function modulos(codigo:string) {
  if(/^\d{9}$/.test(codigo)){
    // Igual à prova física. Quatro pares em C, dígito final em B.
    const valores=[105,...[0,2,4,6].map(i=>Number(codigo.slice(i,i+2))),100,16+Number(codigo[8])];
    const soma=valores.reduce((s,v,i)=>s+v*i);
    return [...valores,soma%103,106].map(v=>Array.from(padroes[v],(n,i)=>(i%2?"0":"1").repeat(Number(n))).join("")).join("");
  }
  const alvo={encodings:[] as {data:string}[]};
  JsBarcode(alvo as unknown as SVGSVGElement,codigo,{format:"CODE128"});
  return alvo.encodings.map(e=>e.data).join("");
}

export function svgEtiqueta(p:EtiquetaJ) {
  if(!p.barcode?.trim()) throw Error("Código de barras ausente.");
  const bits=modulos(p.barcode);
  if(!bits.length || bits.length>212) throw Error("Código incompatível com a etiqueta. Confira a ficha.");
  const passo=bits.length<=106 ? 2 : 1;
  const inicio=Math.round(637-bits.length*passo/2);
  const barras=Array.from(bits.matchAll(/1+/g),m=>
    `<rect x="${inicio+m.index!*passo}" y="5" width="${m[0].length*passo}" height="40" shape-rendering="crispEdges"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 96">${logo}${barras}${linha([p.modelo,p.cor].filter(Boolean).join(" · "),396)}${linha(p.barcode,637)}</svg>`;
}

export function paginas(lote:EtiquetaJ[]){
  if(!lote.length) throw Error("Fila vazia.");
  return lote.map(p=>{
    if(!Number.isInteger(p.quantidade)||p.quantidade<1||p.quantidade>99999) throw Error("Confira o número de etiquetas.");
    return ("<section>"+svgEtiqueta(p)+"</section>").repeat(p.quantidade);
  }).join("");
}

// Documento isolado para não herdar margens, cabeçalho ou cores do PDV.
export function imprimir(lote:EtiquetaJ[], terminou?:()=>void) {
  const conteudo=paginas(lote);
  const frame=document.createElement("iframe");
  frame.title="Impressão JOTS";
  frame.style.cssText="position:fixed;left:-1200px;top:0;width:760px;height:96px;border:0";
  document.body.append(frame);
  try {
    const win=frame.contentWindow;
    if(!win) throw Error("Impressão indisponível neste navegador.");
    const doc=win.document;
    doc.open();
    doc.write(`<!doctype html><html lang="pt-BR"><head><title>JOTS</title><style>
      @page{size:95mm 12mm;margin:0}
      html,body,section,svg{width:95mm;margin:0;padding:0}
      section{height:11.9mm;overflow:hidden;break-inside:avoid}
      section+section{page-break-before:always;break-before:page}
      svg{display:block;height:12mm}
      </style></head><body>${conteudo}</body></html>`);
    doc.close();
    win.addEventListener("afterprint",()=>{terminou?.();setTimeout(()=>frame.remove(),500)},{once:true});
    win.print();
    setTimeout(()=>frame.remove(),600000);
  } catch(e) {frame.remove(); throw e;}
}

// O Chrome não comunica se o papel saiu ou se o operador cancelou a prévia.
// Sem o evento, a estação para e mantém a reserva para conferência manual.
export function despacharNaElgin(itens:EtiquetaJ[]){
  return new Promise<void>((resolve,reject)=>{
    const timer=window.setTimeout(()=>reject(Error("Sem retorno do Chrome")),60000);
    try{
      imprimir(itens,()=>{window.clearTimeout(timer);resolve()});
    }catch(e){window.clearTimeout(timer);reject(e)}
  });
}
