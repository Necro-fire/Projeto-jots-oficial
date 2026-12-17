import { ProductFormDialog } from "./ProductFormDialog";
import {consultarIA, consultarIAEquipe, ensinarIA} from "@/lib/iaJotsRemota";
import {useMemo} from "react";
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from "./ui/dialog";
import {FilaEtiquetas} from "./EtiquetasMatriz";
import {imprimir} from "@/lib/etiquetaJ";
import {supabase} from "@/integrations/supabase/client";
import {toast} from "sonner";
import type {DbProduct} from "@/hooks/useSupabaseData";
import {LinhasVenda} from "./LinhasVenda";
import { useCustosLinha } from "@/hooks/useCustosLinha";
import Cadastro from "@/Cadastro";
import { cadastrarFoto } from "@/lib/cadastrarFoto";
import CustosJ from "@/CustosJ";
import type { Ficha } from "@/lib/cadastroFoto";
import { apenasMatriz, filialRpc, FILIAIS_PILOTO, nomeFilialPiloto } from "@/lib/piloto";

function fichaDoProduto(p:DbProduct):Ficha {
  return {id:p.id, model:p.referencia || p.model, classificacao:p.classificacao || "", frente:p.image_url || "",
    retail_price:p.retail_price, wholesale_price:p.wholesale_price, qtd:String(p.stock), faixa:p.linha_venda, custo:Number(p.custo)||undefined, tipo:p.category==="Solar" || p.category==="Clip-on"?p.category:p.category==="Receituário"?"Grau":"",
    materialHaste:p.material_haste, tipoHaste:p.tipo_haste, ponteArmacao:p.ponte_armacao,
    categoriaIdade:p.categoria_idade==="Infantil"||p.categoria_idade==="Adulto"?p.categoria_idade:undefined,
    material:p.material_aro||"", formato:p.estilo||"", formatoOlho:p.formato_olho||"",genero:p.genero||"",
    aro:p.cor_armacao||"",corHaste:p.cor_haste||"", haste:"",texto:"",
    lens_size:String(p.lens_size||""),bridge_size:String(p.bridge_size||""),temple_size:String(p.temple_size||"")};
}

// Mesmo formato da janela "Novo Produto". O fechamento só ocorre pelo X, para não perder a ficha.
const janela="w-[98vw] sm:max-w-xl lg:max-w-5xl max-h-[94dvh] overflow-y-auto overflow-x-hidden p-3 md:p-5 gap-3";
const manter=(e:Event)=>e.preventDefault();

type Props={apenasCadastro?:boolean; podeVerCusto?:boolean; podeEditar?:boolean; foto?:string; fecharFoto?:()=>void; expandido?:boolean; produtos:DbProduct[]; celular:boolean; carregando:boolean; atualizar:()=>Promise<unknown>; editar:(p:DbProduct)=>void};

// Em Todas só o diálogo da filial escolhida pode abrir. Não iniciar filas em segundo plano.
export default function PainelFiliais({filialAtual,foto,expandido=false,...resto}:Props&{filialAtual:string}){
  const todas=filialAtual==="all";
  const filial=todas?foto:filialAtual;
  if(!filial || !(FILIAIS_PILOTO as readonly string[]).includes(filial) ||
     (apenasMatriz && (todas || filial!=="1"))) return null;
  return <PainelFilial key={filial} filial={filial} foto={foto} estacaoDisponivel={!todas}
    expandido={!todas && expandido} {...resto}/>;
}

function PainelFilial({apenasCadastro=false,podeVerCusto=true,podeEditar=true,filial,foto,fecharFoto,expandido,estacaoDisponivel,produtos,celular,carregando,atualizar,editar}:Props&{filial:string;estacaoDisponivel:boolean}){
  const nome=nomeFilialPiloto(filial);
  const onde=filial==="1"?"matriz":nome;
  const aberto=foto===filial;
  const custos=useCustosLinha(aberto && podeVerCusto && (filial==="1"||filial==="2"));
  const fichas=useMemo(()=>!expandido&&!aberto?[]:produtos.filter(p=>p.filial_id===filial&&!p.is_acessorio&&p.status==="active").map(fichaDoProduto),[produtos,filial,expandido,aberto]);
  const inativas=useMemo(()=>!expandido&&!aberto?[]:produtos.filter(p=>p.filial_id===filial&&!p.is_acessorio&&p.status!=="active").map(fichaDoProduto),[produtos,filial,expandido,aberto]);
  return <>
    <Dialog open={aberto} onOpenChange={o=>{if(!o)fecharFoto?.()}}>
      <DialogContent className={janela} onInteractOutside={manter} onEscapeKeyDown={manter}>
        <DialogHeader>
          <DialogTitle>Cadastrar por foto</DialogTitle>
          <DialogDescription>{nome}</DialogDescription>
        </DialogHeader>
        {carregando?<p role="status">Conferindo produtos da filial…</p>:<div className="rounded-2xl bg-zinc-950 p-2 text-white">
          <Cadastro integracao={{custos,ia:apenasCadastro?consultarIAEquipe:consultarIA,filial,produtos:fichas,inativas,atualizar,celular,podeVerCusto,podeEditar,filialNome:onde,
            acessorio:voltar=><ProductFormDialog open fotoAcessorio presetFilialId={filial} presetQuantidade={1}
              onOpenChange={v=>{if(!v)voltar()}} onSaved={()=>{fecharFoto?.();void atualizar()}}/>,
            abrirExistente:id=>{const p=produtos.find(p=>p.id===id&&p.filial_id===filial);if(p){fecharFoto?.();editar(p)}},
            cadastrar:async (f,ncm,pedido,treino)=>{
              const produto=await cadastrarFoto(f,ncm,podeVerCusto,pedido?.destino==="pc"?pedido.quantidade:undefined,filial,apenasCadastro);
              if(treino)void ensinarIA(filial,produto.id,treino,apenasCadastro).catch(()=>toast.warning("Cadastro salvo. Exemplo da IA sem confirmação. Não repita o cadastro."));
              fecharFoto?.();
              toast.success("Salvo na "+onde+" · "+produto.barcode+(pedido?.destino==="pc"?" · Etiquetas na fila ("+pedido.quantidade+")":""));
              if(pedido?.destino==="aqui"){
                try{imprimir([{modelo:f.model,cor:f.classificacao,barcode:produto.barcode,quantidade:pedido.quantidade}])}
                catch{toast.error("Produto salvo. Reimprima pela ficha, sem repetir o cadastro.")}
              }
              void atualizar();
            }
          }}/>
        </div>}
      </DialogContent>
    </Dialog>
    {/* Recolher o painel mantém o recebimento da Elgin na filial atual. */}
    {estacaoDisponivel && !apenasCadastro && <section id={"painel-"+filial} aria-label={"Etiquetas, linhas e custos · "+nome}
      className={expandido?"space-y-3":"hidden"} hidden={!expandido}>
    <FilaEtiquetas filial={filial} estacao={!celular}/>
    {expandido && !carregando && <LinhasVenda lista={fichas} filial={filial} atualizar={atualizar}/>}
    {podeVerCusto && expandido && !carregando && <CustosJ lista={fichas}
      gravar={async(ids,grupo,custo)=>{
        const {error}=await (supabase as any).rpc("jots_custos_matriz",{_ids:ids,_linha:grupo,_custo:custo,...filialRpc(filial)});
        if(error)throw error;
        await atualizar();
      }}/>}
    </section>}
  </>
}
