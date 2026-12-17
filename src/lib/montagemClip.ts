import type { LenteExtra } from "./especificacaoFoto";

export function fotosExtras(lentes: LenteExtra[]) {
  return lentes.flatMap((l, i) => l.foto ? [{
    src:l.foto, numero:i+1,
    legenda: l.cor && !l.tipo.toLowerCase().includes(l.cor.toLowerCase())
      ? [l.tipo, l.cor].filter(Boolean).join(" · ") : l.tipo,
  }] : []);
}

// Mesma área de 1200 × 1060 para a prévia e a imagem salva. A haste e a
// referência da lente nunca entram no catálogo, só as fotos das capas.
export function desenharClip(
  g:CanvasRenderingContext2D, imgs:HTMLImageElement[], extras:ReturnType<typeof fotosExtras>,
) {
  function foto(img:HTMLImageElement,x:number,y:number,w:number,h:number,preencher=false) {
    const escala = (preencher ? Math.max : Math.min)(w/img.naturalWidth,h/img.naturalHeight);
    const a=img.naturalWidth*escala, b=img.naturalHeight*escala;
    g.save();
    g.beginPath();
    g.roundRect(x,y,w,h,18);
    g.clip();
    g.drawImage(img,x+(w-a)/2,y+(h-b)/2,a,b);
    g.restore();
  }
  g.save();
  const colunas = extras.length>5 ? 2 : 1;
  const linhas = Math.ceil(extras.length/colunas);
  const divisor = colunas===1 ? 852 : 734;
  g.fillStyle="#fff";
  g.fillRect(0,0,1200,1060);
  for (let i=0; i<2; i++) {
    const img=imgs[i];
    // Mostra a largura inteira da armação e limita a altura do corte.
    foto(img,18,14+i*520,divisor-36,512,img.naturalWidth/img.naturalHeight < (divisor-36)/512);
  }
  g.fillStyle="#edf0f4";
  g.fillRect(divisor,0,1200-divisor,1060);
  const passoX=(1200-divisor-20)/colunas;
  const passoY=Math.min(330,988/linhas);
  const topo=61+(988-linhas*passoY)/2;
  g.textAlign="center";
  g.fillStyle="#273446";
  g.font="bold 23px Arial, sans-serif";
  g.fillText("CLIP-ON",(1200+divisor)/2,43);
  for (const [i,lente] of extras.entries()) {
    const x=divisor+16+(i%colunas)*passoX, y=topo+6+Math.floor(i/colunas)*passoY;
    const w=passoX-12, h=passoY-12;
    g.fillStyle="#fff";
    g.beginPath();
    g.roundRect(x,y,w,h,20);
    g.fill();
    foto(imgs[i+2],x+8,y+8,w-16,h-52);
    g.font="bold 21px Arial, sans-serif";
    g.fillStyle="#182131";
    const texto=lente.legenda || "Lente "+lente.numero;
    g.fillText(lente.legenda ? lente.numero+" · "+texto : texto,x+w/2,y+h-16,w-20);
  }
  g.restore();
}
