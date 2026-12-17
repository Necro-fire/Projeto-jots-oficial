// Na marcação 50□21, o leitor de texto pode tomar o quadrado por 0 ou por
// dois dígitos. Usar só o espaço entre as medidas quando as quatro arestas
// estiverem nítidas. A foto e a prévia da haste ficam intactas.
type Trecho = { inicio: number; fim: number; topo: number; base: number };

export function separarMedidas(rgba: Uint8ClampedArray, w: number, h: number) {
  const margem = Math.floor(h * .15);
  const hist = new Uint32Array(256);
  const tom = (x:number, y:number) => rgba[4 * (y*w+x)+1];
  for(let y=margem;y<h-margem;y++)for(let x=0;x<w;x++)hist[tom(x,y)]++;
  const percentil = (q:number) => {
    let faltam = q*w*(h-2*margem);
    for(let i=0;i<256;i++)if((faltam-=hist[i])<=0)return i;
    return 255;
  };
  const fundo=percentil(.5), claro=percentil(.995), escuro=percentil(.005);
  const tinta=claro-fundo>fundo-escuro ? claro : escuro;
  const sinal=Math.sign(tinta-fundo);
  if(Math.abs(tinta-fundo)<85)return;
  const meio=(tinta+fundo)/2;
  const pintado=(x:number,y:number)=>sinal*(tom(x,y)-meio)>0;
  const letras:Trecho[]=[];
  let letra:Trecho|undefined;
  for(let x=0;x<w;x++){
    let n=0, topo=h, base=0;
    for(let y=margem;y<h-margem;y++)if(pintado(x,y)){
      n++;topo=Math.min(topo,y);base=y;
    }
    if(n<2){letra=undefined;continue;}
    if(!letra){
      letra={inicio:x,fim:x,topo,base};
      letras.push(letra);
    }
    letra.fim=x;
    letra.topo=Math.min(letra.topo,topo);
    letra.base=Math.max(letra.base,base);
  }
  const grupo=letras.filter(l=>l.base-l.topo>=11 && l.fim-l.inicio>=3);
  const candidatos=grupo.filter(({inicio,fim,topo,base},i)=>{
    const largura=fim-inicio+1, altura=base-topo+1;
    const depois=grupo.length-i-1;
    if(i<4 || depois<5 || depois>10 || largura/altura<.87 || largura/altura>1.15)return false;
    if(topo===margem || base===h-margem-1 || altura>h*.48)return false;
    const vizinhos=[grupo[i-2],grupo[i-1],grupo[i+1],grupo[i+2]];
    if(vizinhos.some(l=>l.base-l.topo+1<altura*.88 || l.base-l.topo+1>altura*1.55 ||
      Math.abs(l.topo+l.base-topo-base)>altura*.54))return false;
    // Exigir centro vazio e quatro arestas retas. Não apagar um zero arredondado.
    let centro=0;
    for(let j=0;j<5;j++)for(let k=0;k<5;k++){
      const x=inicio+Math.round((.34+j*.08)*(largura-1));
      const y=topo+Math.round((.34+k*.08)*(altura-1));
      if(pintado(x,y))centro++;
    }
    if(centro>2)return false;
    let esquerda=0,direita=0,acima=0,abaixo=0;
    for(let d=0;d<Math.ceil(.17*Math.min(largura,altura));d++){
      let e=0, r=0, a=0, b=0;
      for(let x=inicio;x<=fim;x++){
        if(pintado(x,topo+d))a++;
        if(pintado(x,base-d))b++;
      }
      for(let y=topo;y<=base;y++){
        if(pintado(inicio+d,y))e++;
        if(pintado(fim-d,y))r++;
      }
      esquerda=Math.max(esquerda,e);direita=Math.max(direita,r);
      acima=Math.max(acima,a);abaixo=Math.max(abaixo,b);
    }
    return Math.min(esquerda,direita)>=altura*.83 && Math.min(acima,abaixo)>=largura*.83;
  });
  if(candidatos.length!==1)return;
  const {inicio,fim}=candidatos[0];
  return (ajuste:number)=>{
    const quadro=document.createElement("canvas");
    quadro.width=w; quadro.height=h-2*margem;
    const ctx=quadro.getContext("2d")!;
    const pixels=ctx.createImageData(w,quadro.height);
    const limiar=meio+ajuste*(tinta-fundo);
    for(let y=0;y<quadro.height;y++)for(let x=0;x<w;x++){
      const i=4*(y*w+x);
      const v=x>=inicio-1 && x<=fim+1 ? 255 : 128-5*sinal*(tom(x,y+margem)-limiar);
      pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=v;
      pixels.data[i+3]=255;
    }
    ctx.putImageData(pixels,0,0);
    return quadro;
  };
}
