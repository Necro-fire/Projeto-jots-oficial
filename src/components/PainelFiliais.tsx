import {useMemo,useState} from "react";
import {ChevronDown,ChevronUp} from "lucide-react";
import {Button} from "./ui/button";
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from "./ui/dialog";
import {FilaEtiquetas} from "./EtiquetasMatriz";
import {imprimir} from "@/lib/etiquetaJ";
import {supabase} from "@/integrations/supabase/client";
import {toast} from "sonner";
import type {DbProduct} from "@/hooks/useSupabaseData";
import {faixas, type Faixa} from "@/lib/precosJ";
import Cadastro from "@/Cadastro";
import { cadastrarFoto } from "@/lib/cadastrarFoto";
import CustosJ from "@/CustosJ";
import type { Ficha } from "@/lib/cadastroFoto";
import { FILIAIS_PILOTO, nomeFilialPiloto } from "@/lib/piloto";

function fichaDoProduto(p:DbProduct):Ficha {
  return {id:p.id, model:p.referencia || p.model, classificacao:p.classificacao || "", frente:p.image_url || "",
    qtd:String(p.stock), faixa:p.linha_venda, custo:Number(p.custo)||undefined, tipo:p.category==="Solar"?"Solar":"Grau",
    material:p.material_aro||"", formato:p.estilo||"", formatoOlho:p.formato_olho||"",genero:p.genero||"",
    aro:p.cor_armacao||"",corHaste:p.cor_haste||"", haste:"",texto:"",
    lens_size:String(p.lens_size||""),bridge_size:String(p.bridge_size||""),temple_size:String(p.temple_size||"")};
}

// Mesmo formato da janela "Novo Produto". O fechamento só ocorre pelo X, para não perder a ficha.
const janela="sm:max-w-lg max-h-[90vh] overflow-y-auto";
const manter=(e:Event)=>e.preventDefault();

type Props={produtos:DbProduct[]; celular:boolean; carregando:boolean; atualizar:()=>Promise<unknown>; editar:(p:DbProduct)=>void};

// Em "Todas" aparece um bloco completo por filial, sem seletor. Com uma filial, só o dela.
export default function PainelFiliais({filialAtual,...resto}:Props&{filialAtual:string}){
  const lista=(FILIAIS_PILOTO as readonly string[]).includes(filialAtual)?[filialAtual]:[...FILIAIS_PILOTO];
  return <div className="space-y-6">{lista.map(f=><PainelFilial key={f} filial={f} {...resto}/>)}</div>;
}

function PainelFilial({filial,produtos,celular,carregando,atualizar,editar}:Props&{filial:string}){
  const nome=nomeFilialPiloto(filial);
  const onde=filial==="1"?"matriz":nome;
  // Minimizado por padrão e lembrado por filial. Só esconde: a recepção da Elgin continua ativa.
  const [expandido,expandir]=useState(()=>{try{return localStorage.getItem("jots-painel-"+filial)==="1"}catch{return false}});
  function alternar(){
    const novo=!expandido;
    expandir(novo);
    try{localStorage.setItem("jots-painel-"+filial,novo?"1":"0")}catch{/* a preferência é opcional */}
  }
  const [aberto,abrir]=useState(false);
  const [revisao,revisar]=useState<Ficha>();
  const [pendente,bloquear]=useState(false);
  const fichas=useMemo(()=>produtos.filter(p=>p.filial_id===filial&&!p.is_acessorio&&p.status==="active").map(fichaDoProduto),[produtos,filial]);
  async function definirLinha(linha:Faixa){
    if(!revisao||pendente)return;
    bloquear(true);
    try{
      const {error}=await (supabase as any).rpc("jots_linha_matriz",{_produto:revisao.id,_linha:linha});
      if(error)throw error;
      revisar(undefined);
      toast.success("Linha definida. Preço e saldo mantidos.");
      await atualizar();
    }catch{toast.error("Confira a ficha e atualize a lista antes de tentar novamente.")}
    finally{bloquear(false)}
  }
  return <section className="space-y-3" aria-label="Cadastro por foto e etiquetas">
    <button type="button" onClick={alternar} aria-expanded={expandido} aria-controls={"painel-"+filial}
      className="flex w-full items-center justify-between gap-2 rounded-xl border px-3 min-h-11 text-sm font-medium">
      <span>{nome} · cadastro por foto e etiquetas</span>
      <span className="flex items-center gap-1 text-muted-foreground">
        {expandido?"Minimizar":"Expandir"}{expandido?<ChevronUp className="h-4 w-4" aria-hidden/>:<ChevronDown className="h-4 w-4" aria-hidden/>}
      </span>
    </button>
    <div id={"painel-"+filial} className={expandido?"space-y-3":"hidden"}>
    <FilaEtiquetas filial={filial} estacao={!celular}/>
    <Button className="min-h-12 w-full" disabled={carregando} onClick={()=>abrir(true)}>Cadastrar por foto</Button>
    <Dialog open={aberto} onOpenChange={o=>{if(!o)abrir(false)}}>
      <DialogContent className={janela} onInteractOutside={manter} onEscapeKeyDown={manter}>
        <DialogHeader>
          <DialogTitle>Cadastrar por foto</DialogTitle>
          <DialogDescription>{nome}</DialogDescription>
        </DialogHeader>
        <div className="rounded-2xl bg-zinc-950 p-2 text-white">
          <Cadastro integracao={{produtos:fichas,celular,podeVerCusto:true,filialNome:onde,
            abrirExistente:id=>{const p=produtos.find(p=>p.id===id&&p.filial_id===filial);if(p){abrir(false);editar(p)}},
            cadastrar:async (f,ncm,pedido)=>{
              const produto=await cadastrarFoto(f,ncm,true,pedido?.destino==="pc"?pedido.quantidade:undefined,filial);
              abrir(false);
              toast.success("Salvo na "+onde+" · "+produto.barcode+(pedido?.destino==="pc"?" · Etiquetas na fila ("+pedido.quantidade+")":""));
              if(pedido?.destino==="aqui"){
                try{imprimir([{modelo:f.model,cor:f.classificacao,barcode:produto.barcode,quantidade:pedido.quantidade}])}
                catch{toast.error("Produto salvo. Reimprima pela ficha, sem repetir o cadastro.")}
              }
              void atualizar();
            }
          }}/>
        </div>
      </DialogContent>
    </Dialog>
    <Dialog open={!!revisao} onOpenChange={o=>{if(!o&&!pendente)revisar(undefined)}}>
      <DialogContent className={janela}>
        <DialogHeader>
          <DialogTitle>{revisao?.model} · {revisao?.classificacao}</DialogTitle>
          <DialogDescription>Escolha a linha. O preço atual será mantido.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2">{faixas.map(v=><Button disabled={pendente} key={v} onClick={()=>void definirLinha(v)}>{v}</Button>)}</div>
        <Button variant="outline" disabled={pendente} onClick={()=>revisar(undefined)}>Cancelar</Button>
      </DialogContent>
    </Dialog>
    <CustosJ lista={fichas} editando={revisao?.id||""} revisar={revisar}
      gravar={async(ids,grupo,custo)=>{
        const {error}=await (supabase as any).rpc("jots_custos_matriz",{_ids:ids,_linha:grupo,_custo:custo,_filial:filial});
        if(error)throw error;
        await atualizar();
      }}/>
    </div>
  </section>
}
