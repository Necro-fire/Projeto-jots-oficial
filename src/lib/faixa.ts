// Detecta caracteres de mesma altura junto à guia, nas duas polaridades.
// Usa a área vizinha como fundo, para não confundir a cor da lente com a da tinta.
export function faixa(d:Uint8ClampedArray,w:number,h:number, alternar = false, seguirCurva = false) {
  const limiar = alternar ? 23 : 32;
  const n=w*h, stride=w+1, integral=new Int32Array(stride*(h+1));
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const k=y*stride+x;
    integral[k+stride+1]=integral[k+stride]+integral[k+1]-integral[k]+d[y*w+x];
  }
  const dif=new Int16Array(n),fila=new Int32Array(n);
  for(let i=0;i<n;i++){
    const x=i%w,y=Math.floor(i/w),l=Math.max(0,x-18),r=Math.min(w,x+19),t=Math.max(0,y-18)*stride,b=Math.min(h,y+19)*stride;
    dif[i]=(integral[b+r]-integral[b+l]-integral[t+r]+integral[t+l])*stride/((b-t)*(r-l))-d[i];
  }
  type Letra={l:number;r:number;t:number;b:number;m:number;altura:number};
  let score=0,sign=1,grupo:Letra[]=[];
  let vizinhas:Letra[]=[];
  for (const pol of [1,-1]){
    const visto=new Uint8Array(n),letras:Letra[]=[];
    for(let i=0;i<n;i++){
      if(visto[i]||dif[i]*pol<limiar)continue;
      visto[i]=1;fila[0]=i;
      let l=w,r=0,t=h,b=0,fim=1;
      for(let j=0;j<fim;j++){
        const a=fila[j],x=a%w,y=Math.floor(a/w);
        l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
        for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
          const k=a+dy*w+dx;
          if(k>=0&&k<n&&x+dx>=0&&x+dx<w&&!visto[k]&&dif[k]*pol>=limiar){
            fila[fim++]=k;visto[k]=1;
          }
        }
      }
      const altura=b-t+1,m=(t+b)/2;
      if(altura>=15&&altura<h*.78&&r-l>=3&&r-l<altura*1.55&&fim>altura*1.7&&Math.abs(m-h/2)<h*.34)
        letras.push({l,r,t,b,m,altura});
    }
    letras.sort((a,b)=>a.l-b.l);
    for(const letra of letras){
      const fila=letras.filter(v=>Math.abs(v.m-letra.m)<letra.altura*.42&&v.altura/letra.altura>.6&&v.altura/letra.altura<1.55);
      let g:Letra[]=[];
      for(const v of fila){
        if(g.length&&v.l-g[g.length-1].r>letra.altura*1.55)g=[];
        g.push(v);
        const valor=g.length*Math.sqrt(letra.altura)*(1-Math.abs(letra.m-h/2)/h);
        if(g.length>=3&&valor>score){score=valor;sign=pol;grupo=g.slice();vizinhas=letras}
      }
    }
  }
  if(!grupo.length)return;
  // Em hastes curvas o começo da referência pode sair da linha das medidas.
  // Segue até três caracteres vizinhos de altura e inclinação compatíveis.
  if(seguirCurva && sign===-1 && grupo.length>=5){
    for(let k=0;k<3;k++){
      const [a,b]=grupo;
      const candidatas=vizinhas.filter(v=>{
        const gap=a.l-v.r;
        const dy=v.m-a.m;
        return gap>0 && gap<a.altura*.6 && v.altura>=a.altura*.78 && v.altura<=a.altura*1.25 &&
          Math.abs(dy)<a.altura*.4 && Math.abs(dy-(a.m-b.m))<a.altura*.25;
      });
      const anterior=candidatas[candidatas.length-1];
      if(!anterior)break;
      grupo.unshift(anterior);
    }
  }
  const left=Math.max(0,grupo[0].l-5),right=Math.min(w,grupo[grupo.length-1].r+6);
  const top=Math.max(0,Math.min(...grupo.map(a=>a.t))-6),bottom=Math.min(h,Math.max(...grupo.map(a=>a.b))+7);
  const width=right-left+32,height=bottom-top+32,gray=new Uint8ClampedArray(width*height).fill(255);
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
    gray[(y-top+16)*width+x-left+16]= (alternar ? 295 : 305)-sign*dif[y*w+x]*5;
  }
  // Corrige a curva da haste só na cópia enviada ao leitor.
  if(seguirCurva && sign===-1 && grupo.length>=6 && Math.max(...grupo.map(a=>a.m))-Math.min(...grupo.map(a=>a.m))>grupo[0].altura*.28){
    const original=gray.slice();
    const centros=grupo.map(a=>({x:(a.l+a.r)/2,y:a.m}));
    let j=1;
    for(let x=0;x<width;x++){
      const pos=x+left-16;
      while(j<centros.length-1 && pos>centros[j].x) j++;
      const a=centros[j-1], b=centros[j];
      const delta=(b.y-a.y)/Math.max(1,b.x-a.x);
      const ym=a.y+Math.max(-.4,Math.min(.4,delta))*(pos-a.x);
      const angulo=Math.max(-.38,Math.min(.38,delta));
      for(let y=0;y<height;y++){
        const xx=x-angulo*(y-height/2), yy=y+ym-top+16-height/2;
        const col=Math.floor(xx), lin=Math.floor(yy), fx=xx-col, fy=yy-lin;
        const i=lin*width+col;
        gray[y*width+x]=col>=0 && col+1<width && lin>=0 && lin+1<height && Math.abs(y-height/2)<grupo[0].altura*.65 ?
          (original[i]*(1-fx)+original[i+1]*fx)*(1-fy)+(original[i+width]*(1-fx)+original[i+width+1]*fx)*fy : 255;
      }
    }
  }
  // Estima a inclinação da linha pelas letras afastadas, evitando traços soltos.
  const inclinacoes: number[] = [];
  for (const a of grupo) for (const b of grupo) {
    const dx = (b.l + b.r - a.l - a.r) / 2;
    if (dx > width * 0.35) inclinacoes.push((b.m - a.m) / dx);
  }
  inclinacoes.sort((a,b) => a-b);
  const declive = inclinacoes[Math.floor(inclinacoes.length / 2)] || 0;
  if (alternar && sign === 1 && grupo.length >= 6 && Math.abs(declive) < .16 && Math.abs(declive)*width >= 3) {
    for (let x = 0; x < width; x++) {
      const dy = (x - width/2) * declive;
      const ini = Math.floor(dy), frac = dy - ini;
      const primeiro = dy > 0 ? 0 : height-1;
      for (let k = 0; k < height; k++) {
        const y = dy > 0 ? primeiro+k : primeiro-k;
        const y0 = y+ini;
        const i = y0*width+x;
        gray[y*width+x] = y0 >= 0 && y0+1 < height ? gray[i]*(1-frac) + gray[i+width]*frac : 255;
      }
    }
  }
  if (alternar) {
    // Segunda passagem no mesmo quadro para separar traços estreitos e reflexos.
    const largura = Math.round(width * 1.32);
    const ampliada = new Uint8ClampedArray(largura * height);
    for (let x = 0; x < largura; x++) {
      const pos = Math.max(0, (x + .5) * width / largura - .5);
      const ini = Math.floor(pos), frac = pos - ini;
      for (let y = 0; y < height; y++) {
        const i = y * width + ini;
        ampliada[y * largura + x] = (1-frac)*gray[i] + frac*gray[ini < width-1 ? i+1 : i];
      }
    }
    return {gray:ampliada, width:largura, height};
  }
  return {gray,width,height};
}

// A haste translúcida pode ter um fio ou reflexo que atravessa as letras.
// Subtrair a média horizontal de cada linha reduz esse traço sem cortar a foto.
export function faixaSemReflexo(rgba: Uint8ClampedArray, w:number, h:number, canal:1|2, curto=false) {
  const raio = Math.round(w * (curto ? .036 : .073));
  const sinal = new Uint8ClampedArray(w*h);
  for (let y=0; y<h; y++) {
    const inicio = y*w;
    let soma = 0;
    for (let j=0; j<raio; j++) soma += rgba[4*(inicio+j)+canal];
    for (let x=0; x<w; x++) {
      const i = inicio+x;
      if (x+raio<w) soma += rgba[4*(i+raio)+canal];
      if (x>raio) soma -= rgba[4*(i-raio-1)+canal];
      const largura = 1 + Math.min(x,raio) + Math.min(w-1-x,raio);
      sinal[i] = 100 + 1.65*(rgba[4*i+canal] - soma/largura);
    }
  }
  return faixa(sinal,w,h,false,true);
}
