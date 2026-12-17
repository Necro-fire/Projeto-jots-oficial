import type { Vetores } from "./iaJots";
// A câmera enquadra a peça inteira em 4:3. Fotos da galeria preservam a
// proporção e usam a região central, sem alterar os arquivos do cadastro.
const w=320, h=240;
type Vista = "frente"|"lateral";
export type Aparencia = { formato?:string; aro?:string; corHaste?:string };

export async function analisarFoto(url:string,vista:Vista, vetores?:Vetores):Promise<Aparencia>{
  const img = new Image();
  img.src=url;
  await img.decode();
  if (!img.naturalWidth) return {};
  const c=document.createElement("canvas");
  c.width=w;
  c.height=h;
  const ctx=c.getContext("2d")!;
  const altura=img.naturalHeight*w/img.naturalWidth;
  ctx.drawImage(img,0,(h-altura)/2,w,altura);
  return analisarAparencia(ctx.getImageData(0,0,w,h).data,vista,vetores);
}

function cor(d:Uint8ClampedArray,pontos:number[]) {
  const votos=new Map<string,number>();
  for (const i of pontos) {
    const r=d[i], g=d[i+1], b=d[i+2], max=Math.max(r,g,b), min=Math.min(r,g,b);
    let nome="";
    if (max-min<9 || (max<45 && max-min<13)) {
      if(max<65) nome="Preto";
      else if(max<114) nome="Grafite";
      else if(max<180) nome="Cinza";
    } else if (b>r+8 && b>=g) nome=g+12<r?"Roxo":"Azul";
    else if(g>r+5 && g>b+4) nome="Verde";
    else if(r>=g+8 && b>=g-5 && b<r+9) nome=r-g>38 && g<85?"Vinho":"Rosa";
    else if(r>g+35 && g<90 && b<g+10 && g-b<17) nome="Vermelho";
    else if(r>g+6 && g>b+5) nome=max<145?"Marrom":g-b>32?"Dourado":"Bege";
    if (nome) votos.set(nome,(votos.get(nome)||0)+1);
  }
  const ordem=[...votos].sort((a,b)=>b[1]-a[1]);
  // Reflexos e transparências deixam parte da amostra cinza ou preta.
  const vivas=ordem.filter(([n])=>!["Preto","Grafite","Cinza"].includes(n));
  if(vivas[0] && vivas[0][1]>=Math.max(10,pontos.length*.23,(vivas[1]?.[1]||0)*1.45)) return vivas[0][0];
  if(ordem[0] && ordem[0][1]>=Math.max(12,pontos.length*.52)) return ordem[0][0];
}

// Em uma haste fina a ponteira escura pode ocupar mais pixels que o metal.
// Procura reflexos quentes, finos e alinhados, mais perto da dobradiça.
function reflexoDourado(d:Uint8ClampedArray){
  const linhas = new Map<number, {colunas:Set<number>; brilho:number}>();
  for(let x=183;x<255;x++)for(let y=62;y<156;y++){
    const i=4*(y*w+x), r=d[i],g=d[i+1],b=d[i+2];
    if(!d[i+3] || r<140 || r-g<7 || g-b<6 || r-b<21 || r-b>95)continue;
    let escuros=0;
    for(let j=-5;j<=5;j++){
      const k=i+4*w*j;
      if(d[k+3] && d[k+1]<g-48)escuros++;
    }
    if(escuros<2)continue;
    // Janelas sobrepostas evitam separar os reflexos na divisa de duas faixas.
    for(const faixa of [Math.floor(y/8),Math.floor(y/8)+1]){
      const linha=linhas.get(faixa) ?? {colunas:new Set<number>(),brilho:0};
      linha.colunas.add(x);
      if(r>=180)linha.brilho++;
      if(linha.colunas.size>=12 && linha.brilho>=5)return true;
      linhas.set(faixa,linha);
    }
  }
  return false;
}

const mediana=(valores:number[])=>valores.sort((a,b)=>a-b)[Math.floor(valores.length/2)];

export function analisarAparencia(d:Uint8ClampedArray,vista:Vista,vetores?:Vetores):Aparencia {
  const amostras:number[]=[];
  const bordas:{y:number;largura:number}[]=[];
  for(let y=38;y<204;y++){
    let esq=Infinity,dir=-1;
    for(let x=12;x<w-12;x++){
      const i=4*(y*w+x);
      if(!d[i+3] || d[i+1]>190) continue;
      if(vista==="lateral"){
        // A ponta externa da haste fica à direita no enquadramento guiado.
        if(x<220 || x>275 || y<62 || y>155) continue;
        const dif=Math.max(d[i+1-w*4*7],d[i+1+w*4*7])-d[i+1];
        if(dif>=32 && d[i+1-w*4*7+2] && d[i+1+w*4*7+2]) amostras.push(i);
      }else{
        if(Math.max(d[i-24+1],d[i+24+1])-d[i+1]<30) continue;
        if(x<118) esq=Math.min(esq,x);
        if(x>202) dir=x;
      }
    }
    if(!Number.isFinite(esq)||dir-esq<138||Math.abs(dir+esq-w)>36)continue;
    bordas.push({y,largura:dir-esq});
    for(const x of [esq,dir])for(let j=0;j<9;j++){
      const i=4*(y*w+x+(x===esq?j:-j));
      if(d[i+1]<175 && Math.max(d[i-24+1],d[i+24+1])-d[i+1]>=30)amostras.push(i);
    }
  }
  function registrarCor(){
    if(!vetores || amostras.length<24)return;
    const rgb=[0,1,2].map(c=>mediana(amostras.map(i=>d[i+c])));
    if(rgb.every((v,c)=>amostras.filter(i=>Math.abs(d[i+c]-v)<=35).length>=amostras.length*.7)) vetores[vista]=rgb;
  }
  if(vista==="lateral"){
    registrarCor();
    const nome=cor(d,amostras);
    return {corHaste:nome || (reflexoDourado(d) ? "Dourado" : undefined)};
  }
  if(bordas.length<32)return {};
  registrarCor();
  const topo=bordas[0].y, altura=bordas[bordas.length-1].y-topo+1;
  if(bordas.length<altura*.68)return {};
  const medir=(a:number,b:number)=>mediana(bordas.filter(p=>p.y>=topo+a*altura&&p.y<=topo+b*altura).map(p=>p.largura));
  const acima=medir(.08,.25), meio=medir(.38,.62), abaixo=medir(.75,.92);
  const proporcao=meio*.45/altura;
  let formato:string|undefined;
  if(acima && meio && abaixo && proporcao>.76 && proporcao<2.35){
    if(vetores) vetores.forma=[proporcao,acima/meio,abaixo/meio].map(v=>Math.round(v*100));
    if(acima-abaixo>meio*.105 && acima>meio*1.02) formato="Gatinho";
    else if(Math.max(acima,abaixo)<meio*.94) formato=proporcao<1.16?"Redondo":"Oval";
    else if(Math.min(acima,abaixo)>meio*.89) formato=proporcao>1.38?"Retangular":"Quadrado";
  }
  return {formato,aro:cor(d,amostras)};
}
