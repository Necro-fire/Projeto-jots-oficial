import { useEffect, useState } from "react";
import { Camera, ImagePlus, Trash2 } from "lucide-react";
import CameraJ from "@/CameraJ";
import { fotoLocal, type Ficha } from "@/lib/cadastroFoto";
import { DadosLenteClip } from "./CamposLente";
import { CATEGORIAS_IDADE } from "@/data/productConstants";
import { lenteVazia, limiteLentes, idadePelaLente, type LenteExtra, type CategoriaIdade } from "@/lib/especificacaoFoto";
import { compor, padrao, vitrine } from "@/lib/vitrine";

export function CategoriaFoto({medida,manual,mudar}:{
  medida:string; manual?:CategoriaIdade; mudar:(idade?:CategoriaIdade)=>void;
}) {
  const sugestao=idadePelaLente(medida);
  return <div className="space-y-2" role="group" aria-label="Categoria da armação">
    <div className="flex justify-between items-center gap-1">
      <h3 className="font-semibold text-sm">Categoria da armação</h3>
      {manual && <button type="button" className="text-xs text-blue-300 underline min-h-9"
        onClick={()=>mudar()}>{sugestao?"Voltar à sugestão":"Limpar"}</button>}
    </div>
    <div className="grid grid-cols-2 gap-2">
      {CATEGORIAS_IDADE.map(v=><button key={v} type="button" aria-pressed={(manual||sugestao)===v}
        onClick={()=>mudar(v)}
        className="rounded-xl bg-zinc-800 min-h-11 font-semibold aria-pressed:text-white aria-pressed:bg-blue-600">{v}</button>)}
    </div>
    <p aria-live="polite" className="text-xs leading-5 text-zinc-300">
      {manual ? "Escolha manual mantida ao reler a medida." :
        sugestao ? "Sugestão para "+medida+" mm. Toque para alterar." :
        Number(medida)===50 ? "Com 50 mm, escolha a categoria pela peça." :
        "Abaixo de 50 mm, infantil. Acima de 50 mm, adulto."}
    </p>
  </div>;
}

export function LentesClip({lentes,alterar,esperar,ocupado,classe}:{
  lentes:LenteExtra[]; alterar:(l:LenteExtra[])=>void; esperar:(delta:number)=>void;
  ocupado:boolean; classe:string;
}) {
  const [camera,abrir]=useState<number>();
  const [erro,avisar]=useState("");
  const [lendo,ler]=useState(false);
  const [reduzir,pedir]=useState<number>();
  function tamanho(n:number) {
    if (n<lentes.length && lentes.slice(n).some(l=>l.tipo||l.cor||l.polarizado||l.foto)) {pedir(n);return}
    alterar(Array.from({length:n},(_,i)=>lentes[i]||lenteVazia()));
  }
  function mudar(i:number,p:Partial<LenteExtra>) {
    alterar(lentes.map((l,j)=>j===i?{...l,...p}:l));
  }
  async function adicionar(i:number,fonte:File|string) {
    if (lendo) return;
    ler(true);esperar(1);avisar("");
    try {
      const arquivo=typeof fonte==="string" ?
        new File([await (await fetch(fonte)).blob()],"capa.jpg",{type:"image/jpeg"}) : fonte;
      mudar(i,{foto:await fotoLocal(arquivo,720)});
    } catch {
      avisar("Não foi possível abrir a foto. Tente outra imagem.");
    } finally {ler(false);esperar(-1)}
  }
  return <section className="rounded-2xl border border-blue-400/30 bg-blue-950/25 p-3 space-y-3">
    {camera!==undefined && <CameraJ inicial={2} refazerUma avulsa={"Lente extra "+(camera+1)}
      usar={(_,src)=>void adicionar(camera,src)} fechar={()=>abrir(undefined)}/>}
    <label className="flex justify-between items-center gap-3 font-semibold">
      Lentes extras
      <select aria-label="Lentes extras" className={classe+" !w-20 !mt-0"} disabled={ocupado || lendo} value={lentes.length}
        onChange={e=>{pedir(undefined);tamanho(Number(e.target.value))}}>
        {Array.from({length:limiteLentes},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}
      </select>
    </label>
    <p className="text-xs text-zinc-300">Conte só as lentes que encaixam na armação. As fotos são opcionais e aparecem ao lado da peça no catálogo.</p>
    {reduzir!==undefined && <div role="alert" className="rounded-lg bg-amber-950 px-3 py-2 text-sm">
      Remover os dados e fotos a partir da lente {reduzir+1}?
      <div className="flex justify-between gap-3">
        <button type="button" className="min-h-11" onClick={()=>pedir(undefined)}>Manter</button>
        <button type="button" className="min-h-11 font-semibold" onClick={()=>{alterar(lentes.slice(0,reduzir));pedir(undefined)}}>Remover lentes</button>
      </div>
    </div>}
    <fieldset disabled={lendo || reduzir!==undefined} className="space-y-3 min-w-0">
      {lentes.map((l,i)=><div className="space-y-2 pt-2 border-t border-blue-200/20" key={i}>
        <div className="flex items-center gap-2">
          {l.foto && <img src={l.foto} alt={"Lente extra "+(i+1)} className="h-12 w-16 object-contain rounded-md bg-white"/>}
          <strong className="mr-auto text-sm">Lente {i+1}</strong>
          <button type="button" className="min-h-11 flex items-center gap-1 text-blue-300 text-sm"
            aria-label={"Fotografar lente "+(i+1)} onClick={()=>abrir(i)}><Camera size={18}/>Foto</button>
          <label className="cursor-pointer min-h-11 flex items-center gap-1 text-sm text-blue-300 focus-within:ring-1">
            <ImagePlus size={18}/>{l.foto?"Trocar":"Galeria"}
            <input type="file" accept="image/*" className="sr-only" aria-label={"Foto da lente extra "+(i+1)}
              onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)void adicionar(i,file)}}/>
          </label>
          {l.foto && <button className="min-h-11 px-1 text-red-300" type="button" aria-label={"Remover foto da lente "+(i+1)}
            onClick={()=>mudar(i,{foto:undefined})}><Trash2 size={17}/></button>}
        </div>
        <DadosLenteClip lente={l} numero={i+1} classe={classe} mudar={p=>mudar(i,p)}/>
      </div>)}
    </fieldset>
    {lendo && <p role="status">Preparando a foto…</p>}
    {erro && <p role="alert" className="text-sm text-amber-200">{erro}</p>}
  </section>;
}

// Mostrar o mesmo JPEG que será gerado ao salvar. Adiar enquanto a pessoa digita.
export function PreviaCatalogo({f}:{f:Ficha}) {
  const [url,mostrar]=useState("");
  const [falha,avisar]=useState(false);
  useEffect(()=>{
    let ativo=true;
    const timer=window.setTimeout(()=>{
      const p=vitrine({...f, marca:"J", tipo:f.tipo==="Grau" ? "Receituário" : f.tipo, model:f.model.trim().toUpperCase()});
      if (!p) {avisar(true);return}
      compor(p,{...padrao,suave:true}).then(src=>{
        if(ativo){mostrar(src);avisar(false)}
      },()=>{if(ativo)avisar(true)});
    },350);
    return ()=>{ativo=false;clearTimeout(timer)};
  },[f.tipo,f.frente,f.lateral,f.haste,f.lentesExtras,f.model,f.classificacao,f.faixa,f.material,
     f.formato,f.formatoOlho,f.aro,f.corHaste,f.lens_size,f.bridge_size,f.temple_size]);
  return falha ? <p role="alert">Confira as fotos da montagem.</p> :
    url ? <img className="rounded-xl w-full" alt={f.tipo==="Clip-on" && f.lentesExtras?.some(l=>l.foto) ? "Prévia do clip-on com lentes extras" : "Prévia da foto dupla"} src={url}/> :
    <p role="status">Montando a prévia…</p>;
}
