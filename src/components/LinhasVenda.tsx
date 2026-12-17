import {useLayoutEffect,useRef,useState} from "react";
import {ZoomIn, ZoomOut, RotateCcw} from "lucide-react";
import {Button} from "./ui/button";
import {Dialog,DialogContent,DialogTitle,DialogDescription} from "./ui/dialog";
import {definicao,dinheiro,linhaPeloPar,linhaPeloVarejo,venda,type Definicao,type Faixa} from "@/lib/precosJ";
import type {Ficha} from "@/lib/cadastroFoto";
import {supabase} from "@/integrations/supabase/client";
import {nomeFilialPiloto} from "@/lib/piloto";
import {toast} from "sonner";

const ordem: Faixa[]=["Promocional","Basic","Premium","Gold"];
const preco=(n?:number)=>n?dinheiro(n):"—";
const par=(f:Faixa)=>venda(f).wholesale_price+" / "+venda(f).retail_price;
function sugestao(p:Ficha) {
  return linhaPeloPar(p) || (!p.wholesale_price ? linhaPeloVarejo(p.retail_price) : undefined);
}

function Foto({p}:{p: Ficha}){
  const [zoom,setZoom]=useState(1);
  const [falhou,falhar]=useState(false);
  const quadro=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const el=quadro.current;
    if(el){el.scrollLeft=(el.scrollWidth-el.clientWidth)/2;el.scrollTop=(el.scrollHeight-el.clientHeight)/2}
  },[zoom]);
  if(!p.frente||falhou)return <p role="status" className="rounded-lg p-4 bg-muted">Foto indisponível. Confira a ficha antes de escolher.</p>;
  return <div className="min-w-0">
    <div ref={quadro} className="overflow-auto rounded-lg bg-zinc-100 max-h-[46dvh]">
      <img alt={p.model+" "+p.classificacao} src={p.frente} onError={()=>falhar(true)}
        className="block max-w-none object-contain"
        style={{width:zoom*100+"%",height:zoom*46+"dvh"}}/>
    </div>
    <div className="flex items-center justify-center gap-2 pt-1">
      <Button size="icon" variant="ghost" disabled={zoom<=1} onClick={()=>setZoom(zoom-1)} aria-label="Diminuir foto"><ZoomOut/></Button>
      <Button variant="ghost" size="sm" onClick={()=>setZoom(1)} aria-label="Restaurar foto"><RotateCcw/>{zoom}00%</Button>
      <Button size="icon" variant="ghost" disabled={zoom>=4} onClick={()=>setZoom(zoom+1)} aria-label="Ampliar foto"><ZoomIn/></Button>
    </div>
  </div>;
}

type Revisao={ficha:Ficha; linha?:Faixa};
type Lote={itens:Definicao[];modo:"par"|"varejo"};
export function LinhasVenda({lista,filial,atualizar}:{lista:Ficha[];filial:string;atualizar:()=>Promise<unknown>}){
  const pendentes=lista.filter(p=>!p.faixa);
  const pares=pendentes.filter(linhaPeloPar);
  const conferir=pendentes.filter(p=>!linhaPeloPar(p));
  const varejo=conferir.filter(p=>!p.wholesale_price && linhaPeloVarejo(p.retail_price));
  const [revisao,revisar]=useState<Revisao>();
  const [lote,prever]=useState<Lote>();
  const [busy,esperar]=useState(false);
  const [limite,mostrar]=useState(20);
  const [busca,filtrar]=useState("");
  const [erro,avisar]=useState("");
  const ordenar=[...conferir,...pares].filter(p=>(p.model+" "+p.classificacao).toLowerCase().includes(busca.trim().toLowerCase()));
  const nome=nomeFilialPiloto(filial);
  const p=revisao?.ficha;
  const abrir=(f:Ficha)=>{avisar("");revisar({ficha:f,linha:sugestao(f)})};
  function fechar(){revisar(undefined);prever(undefined);avisar("")}
  function preparar(modo:Lote["modo"]){
    avisar("");
    prever({modo,itens:(modo==="par"?pares:varejo).map(f=>definicao(f,sugestao(f)!))});
  }
  async function salvar(itens:Definicao[],modo:"par"|"varejo"|"manual"){
    if(busy||!itens.length)return;
    esperar(true);
    try{
      const {data,error}=await (supabase as any).rpc("jots_definir_linhas",{_filial:filial,_modo:modo,
        _itens:itens.map(({foto,...item})=>modo==="manual"?{...item,foto}:item)});
      if(error||data!==itens.length){
        if(error?.code==="PGRST202"||error?.code==="42883") {
          avisar("O banco precisa da atualização de linhas de venda. Avise o administrador.");
        }else{
          avisar("Não foi possível confirmar. Feche e confira as fichas atualizadas antes de repetir.");
        }
        return;
      }
      fechar();
      toast.success(itens.length===1?"Linha salva.":itens.length+" linhas salvas.");
    }catch{avisar("Sem confirmação. Confira as fichas antes de tentar novamente.")}
    finally{esperar(false);void atualizar()}
  }
  if(!pendentes.length&&!lote&&!p)return null;
  return <details className="rounded-xl border border-red-400/40 bg-zinc-900 p-3 text-zinc-100 space-y-3 text-sm">
    <summary className="cursor-pointer font-semibold text-red-300">Sem linha de venda · {pendentes.length}</summary>
    <p>{pares.length} com os dois preços da tabela · {conferir.length} para conferir</p>
    {!busca.trim() && <div className="flex flex-wrap gap-2">
      {!!pares.length && <Button size="sm" onClick={()=>preparar("par")}>Classificar em lote ({pares.length})</Button>}
      {!!varejo.length && <Button size="sm" variant="outline" onClick={()=>preparar("varejo")}>Revisar só pelo varejo ({varejo.length})</Button>}
    </div>}
    <p className="text-xs text-zinc-300">Toda a filial · Toque na foto para ampliar e escolher a linha.</p>
    <input className="w-full rounded-lg border bg-background px-3 py-2" aria-label="Pesquisar pendências" placeholder="Buscar modelo ou cor" value={busca}
      onChange={e=>{filtrar(e.target.value);mostrar(20)}}/>
    {ordenar.slice(0,limite).map(f=><button type="button" className="flex items-center gap-3 text-left w-full border-t pt-3" key={f.id} onClick={()=>abrir(f)}
      aria-label={"Definir linha de "+f.model+" "+f.classificacao}>
      <span className="relative shrink-0 size-16 rounded-lg overflow-hidden bg-zinc-800">
        {f.frente && <img loading="lazy" className="size-full object-contain" alt="" src={f.frente}/>}
        <ZoomIn size={22} className="absolute bottom-0 right-0 bg-black/80 rounded p-0.5"/>
      </span>
      <span className="min-w-0 break-words">
        <b>{f.model} · {f.classificacao}</b>
        <span className="block text-xs text-zinc-300">Atacado {preco(f.wholesale_price)} · Varejo {preco(f.retail_price)}</span>
        <span className="text-blue-300">{linhaPeloPar(f) || (sugestao(f)?"Conferir "+sugestao(f)+" pelo varejo":"Conferir pela foto")}</span>
      </span>
    </button>)}
    {limite<ordenar.length && <Button variant="outline" onClick={()=>mostrar(limite+20)}>Ver mais ({ordenar.length-limite})</Button>}
    {!ordenar.length && <p>Nenhum modelo encontrado.</p>}
    <Dialog open={!!p||!!lote} onOpenChange={o=>{if(!o&&!busy)fechar()}}>
      <DialogContent className="max-w-2xl max-h-[96dvh] overflow-y-auto grid-cols-[minmax(0,1fr)] gap-2 p-4">
        {p && <>
          <DialogTitle className="pr-8 break-words">{p.model} · {p.classificacao}</DialogTitle>
          <DialogDescription>{nome} · Atacado {preco(p.wholesale_price)} · Varejo {preco(p.retail_price)}</DialogDescription>
          <Foto key={p.id} p={p}/>
          <p className="text-sm">{linhaPeloPar(p)?"Sugestão pelos dois preços":sugestao(p)?"Sugestão só pelo varejo. Confira a foto.":"Escolha pela foto ou deixe para depois."}</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {ordem.map(f=><Button key={f} disabled={busy} variant={revisao.linha===f?"default":"outline"} aria-pressed={revisao.linha===f}
              className="flex-col gap-0 h-12 px-1" onClick={()=>revisar({ficha:p,linha:f})}>{f}<small>R$ {par(f)}</small></Button>)}
          </div>
          {revisao.linha && sugestao(p) && sugestao(p)!==revisao.linha && <p className="text-amber-300 text-sm">Linha diferente da sugestão. Confira antes de salvar.</p>}
        </>}
        {lote && <>
          <DialogTitle className="pr-8">Conferir lote · {nome}</DialogTitle>
          <DialogDescription>{lote.modo==="par"?"Somente pares exatos de atacado e varejo.":"Estas fichas estão sem preço de atacado. Confirme apenas se o varejo sozinho define a linha."} A seleção considera toda a filial.</DialogDescription>
          {ordem.map(f=><div className="border-b flex justify-between py-2 text-sm" key={f}>
            <span>{f} · {lote.modo==="par"?"R$ "+par(f):"Varejo R$ "+venda(f).retail_price}</span>
            <b>{lote.itens.filter(i=>i.linha===f).length}</b></div>)}
        </>}
        <p className="text-xs text-muted-foreground">Só a linha muda. Preços, custos e estoque permanecem iguais.</p>
        {erro && <p role="alert" className="text-red-300">{erro}</p>}
        <div className="flex gap-2 justify-end">
          <Button variant="outline" disabled={busy} onClick={fechar}>Cancelar</Button>
          <Button disabled={busy||(!lote&&!revisao?.linha)} onClick={()=>{
            if(lote)void salvar(lote.itens,lote.modo);
            else if(revisao?.linha)void salvar([definicao(revisao.ficha,revisao.linha)],"manual");
          }}>{busy?"Salvando…":lote?"Confirmar "+lote.itens.length+(lote.itens.length===1?" ficha":" fichas"):"Salvar linha"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  </details>;
}
