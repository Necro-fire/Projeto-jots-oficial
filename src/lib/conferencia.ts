import {interpretar, normalizar} from "./cadastroFoto";

export function conferir(haste:string,lente:string){
 const principal=interpretar(haste), apoio=interpretar(lente.trim().replace(/^100\s*%?\s*NYLON\s*/i,""));
 if(!apoio.model && /^[a-z]{2,4}[0-9]{3,6}$/i.test(lente.trim())) apoio.model=lente.trim().toUpperCase();
 const campos={...principal}, avisos:string[]=[];
 for(const [k,nome] of [["model","Modelo"],["classificacao","Cor"],["lens_size","Olho"],["bridge_size","Ponte"],["temple_size","Haste"]] as const){
   const a=principal[k], b=apoio[k];
   if(!b || normalizar(a)===normalizar(b)) continue;
   if(!a && k!=="classificacao") campos[k]=b;
   if(!a && k==="classificacao"){avisos.push("Confira o código C na haste ou digite manualmente.");continue;}
   avisos.push(a ? nome+" · haste "+a+" / lente "+b : nome+" · só na lente "+b);
 }
 // Uma fonte perdeu a inicial e a outra perdeu um dígito interno.
 // Apenas oferecer a combinação para revisão, sem substituir a haste.
 const a=principal.model.match(/^([A-Z]{1,3})(\d{3,6})$/);
 const b=apoio.model.match(/^([A-Z]{2,4})(\d{2,5})$/);
 const sugestao=a && b && b[1].slice(1)===a[1] &&
   principal.classificacao && principal.classificacao===apoio.classificacao &&
   [...a[2]].some((_,i)=>i>0 && i<a[2].length-1 && a[2].slice(0,i)+a[2].slice(i+1)===b[2])
   ? b[1]+a[2] : "";
 return {campos,avisos,principal,apoio,sugestao};
}

// Medianas em duas áreas internas e duas faixas externas, com a peça centralizada.
export function estimar(p:Uint8ClampedArray){
 function amostra(x:number,y:number){
   return [0,1,2].map(k=>{
     const v:number[]=[];
     for(let j=y-4;j<=y+4;j++) for(let i=x-6;i<=x+6;i++) v.push(p[4*(j*120+i)+k]);
     return v.sort((a,b)=>a-b)[58];
   });
 }
 const lados=[34,86].map(x=>{
   const a=amostra(x,20),b=amostra(x,69);
   if(a.some((v,i)=>Math.abs(v-b[i])>50))return "";
   const fundo=a.map((v,i)=>(v+b[i])/2);
   if(Math.min(...fundo)<120 || Math.max(...fundo)-Math.min(...fundo)>48)return "";
   const t=amostra(x,45).map((v,i)=>v/fundo[i]);
   const luz=t.reduce((s,v)=>s+v,0)/3;
   const cor=Math.max(...t)-Math.min(...t);
   if(luz<.71 || (cor>.22 && luz<1.03))return "Solar";
   return luz>.89 && luz<1.12 && cor<.10 ? "Grau":"";
 });
 return lados[0]===lados[1]?lados[0]:"";
}
export async function tipoDaFoto(url:string){
 const img=new Image();img.src=url;await img.decode();
 if(!img.naturalWidth)return "";
 const c=document.createElement("canvas");c.width=120;c.height=90;
 const ctx=c.getContext("2d")!;
 ctx.drawImage(img,0,0,120,90);
 return estimar(ctx.getImageData(0,0,120,90).data);
}
