import { referenciaAcessorio } from "@/lib/etiquetaAcessorio";
import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { despacharNaElgin, imprimir, svgEtiqueta, type EtiquetaJ } from "@/lib/etiquetaJ";
import { ModalImprimirEtiqueta } from "./ModalImprimirEtiqueta";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "./ui/dialog";
import { nomeFilialPiloto, filialRpc, apenasMatriz } from "@/lib/piloto";

type Pedido = EtiquetaJ & {id:number;ocupada:boolean};
type Lote = {itens:Pedido[];reserva:string};

// Na fila original a referência de um acessório é o NCM. Resolver por código
// e filial, sem usar o NCM como identificação e sem consultar para armações.
export async function identificarAcessorios(itens:Pedido[],filial:string) {
  const codigos=[...new Set(itens.filter(p=>!p.cor && /^\d{8}$/.test(p.modelo)).map(p=>p.barcode))];
  if(!codigos.length) return itens;
  const nomes=new Map<string,string>();
  for(let i=0;i<codigos.length;i+=80){
    const {data,error}=await supabase.from("produtos")
      .select("barcode,model,categoria_acessorio,tipo_acessorio,variacao_acessorio")
      .eq("filial_id",filial).eq("is_acessorio",true).in("barcode",codigos.slice(i,i+80));
    if(error) throw Error("Confira as fichas de acessórios.");
    for(const p of data||[]) nomes.set(p.barcode,referenciaAcessorio(p));
  }
  if(codigos.some(c=>!nomes.has(c))) throw Error("Acessório não localizado na filial.");
  return itens.map(p=>nomes.has(p.barcode)?{...p,modelo:nomes.get(p.barcode)!}:p);
}

async function fila(acao:"listar"|"reservar"|"confirmar"|"liberar",filial:string,lote?:Lote){
  const {data,error}=await (supabase as any).rpc("etiquetas_matriz",{
    _acao:acao,...filialRpc(filial),...(lote?{_ids:lote.itens.map(p=>p.id),_reserva:lote.reserva}:{})
  });
  if(error) throw Error(error.message);
  return acao==="listar"?identificarAcessorios(data as Pedido[],filial):data as Pedido[];
}

const total=(l:EtiquetaJ[])=>l.reduce((s,p)=>s+p.quantidade,0);
const dica="Papel JOTS 95 × 12 mm, escala 100%, sem margens ou cabeçalhos. Todas as páginas e 1 cópia.";

// Só processa IDs que surgirem depois da ativação nesta página.
// A reserva do banco impede duas estações de despacharem o mesmo pedido.
function ReceberNoPC({filial, consultar, bloqueado, aoMudar, contaEstacao}:{
  contaEstacao?:string;
  filial:string;
  consultar:()=>Promise<Pedido[]>;
  bloqueado:boolean;
  aoMudar:(ligado:boolean)=>void;
}){
  const [fase,mudar]=useState<"off"|"iniciando"|"ativa"|"enviando">("off");
  const [erro,avisar]=useState("");
  const [ultimo,registrar]=useState("");
  const sessao=useRef<AbortController>();
  const atualizar=useRef(consultar);
  atualizar.current=consultar;
  useEffect(()=>()=>{
    sessao.current?.abort();
    sessao.current=undefined;
  },[]);

  const chave=filial==="2" && contaEstacao ? "jots:elgin2:receber:"+contaEstacao : "";
  const [armazenamento, falhou]=useState(false);
  function lembrar(ativo:boolean){
    if(!chave)return;
    try{
      if(ativo)localStorage.setItem(chave,"sim");
      else localStorage.removeItem(chave);
      falhou(false);
    }catch{falhou(true)}
  }
  function parar(motivo=""){
    lembrar(false);
    sessao.current?.abort();
    sessao.current=undefined;
    aoMudar(false);
    mudar("off");
    avisar(motivo);
  }
  async function ativar(){
    if(sessao.current||bloqueado)return;
    const controle=new AbortController();
    const {signal}=controle;
    sessao.current=controle;
    aoMudar(true);
    avisar("");
    mudar("iniciando");
    let timer:number;
    signal.addEventListener("abort",()=>window.clearTimeout(timer),{once:true});
    let anteriores:number[];
    const despachados=new Set<number>();
    let consultando=false;
    let revisar=false;
    function agendar(ms:number){
      if(signal.aborted)return;
      window.clearTimeout(timer);
      timer=window.setTimeout(receber,ms);
    }
    function acordar(){
      if(signal.aborted)return;
      if(consultando)revisar=true;
      else agendar(0);
    }
    async function receber(){
      if(signal.aborted||consultando)return;
      consultando=true;
      let iniciou=false;
      try{
        // Uma única chamada seleciona e reserva o primeiro pedido novo.
        // Só os pedidos anteriores à ativação precisam voltar ao servidor.
        const reserva=crypto.randomUUID();
        const {data,error}=await (supabase as any).rpc("proxima_etiqueta_matriz",{
          _ignorar:anteriores,_reserva:reserva,...filialRpc(filial),
        });
        if(error||!Array.isArray(data)||data.length>1)throw Error("Fila indisponível");
        const p:Pedido|undefined=data[0];
        if(p){
          if(p.ocupada||anteriores.includes(p.id)||despachados.has(p.id))throw Error("Confira a fila.");
          const lote={itens:[p],reserva};
          try { lote.itens=await identificarAcessorios(lote.itens,filial); }
          catch(erro){await fila("liberar",filial,lote);throw erro}
          if(signal.aborted){
            await fila("liberar",filial,lote);
            return;
          }
          mudar("enviando");
          iniciou=true;
          despachados.add(p.id);
          await despacharNaElgin(lote.itens);
          // O Chrome confirma o envio, sem comprovar a saída do papel.
          await fila("confirmar",filial,lote);
          iniciou=false;
          if(signal.aborted)return;
          registrar([lote.itens[0].modelo,p.cor,p.barcode,p.quantidade+" un."].filter(Boolean).join(" · "));
          revisar=true; // busca o próximo sem aguardar o intervalo de segurança
        }
        if(signal.aborted)return;
        mudar("ativa");
        consultando=false;
        agendar(revisar ? 0 : 1000);
        revisar=false;
      }catch{
        if(signal.aborted)return;
        parar(iniciou
          ?"Envio incerto. Confira a Elgin e a fila antes de repetir. O pedido pode ficar reservado por até 10 minutos."
          :"Recepção pausada. Confira a conexão e a fila antes de reativar.");
      }
    }
    try{
      const antigos=await atualizar.current();
      if(signal.aborted)return;
      anteriores=antigos.map(p=>p.id);
      lembrar(true);
      mudar("ativa");
      // Um aviso apenas antecipa a consulta. Dados e permissões vêm da fila.
      agendar(1000);
      window.addEventListener("focus",acordar,{signal});
      window.addEventListener("online",acordar,{signal});
      document.addEventListener("visibilitychange",acordar,{signal});
      try{
        const canal=supabase.channel(apenasMatriz?"jots-fila-matriz":"jots-fila-"+filial,{config:{private:true}});
        signal.addEventListener("abort",()=>{void supabase.removeChannel(canal)},{once:true});
        canal.on("broadcast",{event:"novo"},acordar).subscribe();
      }catch{/* Continua a consulta periódica se o canal não estiver disponível. */}
    }catch{
      if(!signal.aborted)parar("Não consegui iniciar a recepção. Confira a conexão e tente de novo.");
    }
  }
  const iniciar=useRef(ativar);
  iniciar.current=ativar;
  useEffect(()=>{
    if(!chave)return;
    try{
      if(localStorage.getItem(chave)==="sim") void iniciar.current();
    }catch{falhou(true)}
  },[chave]);
  const [orientar,mostrar]=useState(false);
  return <div className="space-y-2 px-3 pb-3">
    <div className="flex flex-wrap items-center gap-3">
      {fase==="off"?
        <>
          {filial==="2" && !chave && !bloqueado &&
            <Button asChild><a href="jots-elgin2://abrir/" onClick={()=>mostrar(true)}>Abrir Elgin 2</a></Button>}
          <Button variant={filial==="2"&&!chave?"outline":"default"} disabled={bloqueado}
            onClick={()=>void ativar()}>{chave?"Ativar e lembrar neste PC":"Receber do celular"}</Button>
        </>:
        <>
          <span role="status" className="font-semibold text-emerald-400">
            {fase==="iniciando"?"Conectando…":fase==="enviando"?"Enviando à Elgin…":"Aguardando o celular"}
          </span>
          <Button variant="outline" disabled={fase==="enviando"} onClick={()=>parar()}>Pausar</Button>
        </>}
    </div>
    {armazenamento && <p role="alert">O navegador bloqueou a preferência. Confira a recepção ao reabrir.</p>}
    {filial==="2" && !chave && fase==="off" && <p className="text-sm text-muted-foreground">
      {orientar ? "Confirme a abertura no Windows. Se nada abrir, use o atalho JOTS Elgin 2 na área de trabalho. Confira “Aguardando o celular” na janela da Elgin." :
      "No PC da impressora, use Abrir Elgin 2 com o pacote V3. Receber do celular usa esta aba e pode pedir confirmação."}
    </p>}
    {erro && <p role="alert" className="text-red-400">{erro}</p>}
    <p className="text-sm text-muted-foreground">{fase==="off"?
      "Ative a recepção antes de enviar. Os pedidos antigos ficam na fila manual.":
      "Deixe esta página aberta. Pedidos anteriores continuam na fila manual."}</p>
    {!chave && <details className="text-sm">
      <summary className="cursor-pointer text-blue-400 py-1">Como imprimir sem clicar no PC?</summary>
      <ol className="list-decimal pl-5 space-y-1 text-muted-foreground">
        <li>Pause a recepção nas outras janelas. Uma aba comum do Chrome pode pedir confirmação a cada etiqueta.</li>
        {filial==="2" && <li>Na V3, instale uma vez no computador da Elgin. Use “Abrir Elgin 2” e, na janela da estação, “Ativar e lembrar neste PC”. Deixe a outra aba com a recepção desligada.</li>}
        <li>{filial==="2"?"Na versão anterior, abra ":"Abra "}{filial==="2" ? "Elgin-Filial2.cmd" : filial==="1" ? "Elgin-Matriz.cmd" : "o atalho da Elgin desta filial"} no PC da impressora. Se aparecer a configuração, imprima uma etiqueta de teste, feche a janela e abra o atalho de novo.</li>
        <li>Após o aviso de modo direto, use só a janela sem barra de endereço. Confira a filial e ative “Receber do celular”. Teste com um pedido novo.</li>
        <li>Se já imprimiu, não repita o cadastro. Confira a fila antes de reimprimir.</li>
      </ol>
    </details>}
    {ultimo && <p className="text-sm break-words">Último envio ao Chrome · {ultimo}. Confira o papel antes de reimprimir.</p>}
  </div>;
}

export function RecepcaoElgin2({conta}:{conta:string}){
  return <ReceberNoPC key={conta} filial="2" contaEstacao={conta}
    consultar={()=>fila("listar","2")} bloqueado={false} aoMudar={()=>{}}/>;
}

export function FilaEtiquetas({estacao=false,filial="1"}:{estacao?:boolean;filial?:string}){
  const [ativo,ativar]=useState(false);
  const [aberta,abrir]=useState(false);
  const [ocupado,aguardar]=useState(false);
  const [lote,selecionar]=useState<Lote>();
  const {data:pedidos=[],refetch,isError,isLoading}=useQuery({
    queryKey:["etiquetas-matriz",filial], queryFn:()=>fila("listar",filial),
    refetchInterval:ativo?false:aberta?10000:30000,refetchOnWindowFocus:!ativo,retry:1,gcTime:0,
  });
  async function consultar(){
    const atual=await refetch({throwOnError:true});
    if(!Array.isArray(atual.data))throw Error("Fila indisponível");
    return atual.data;
  }
  async function enviar(itens:Pedido[]){
    if(ocupado||lote||ativo)return;
    aguardar(true);
    try{
      const proximo={itens,reserva:crypto.randomUUID()};
      await fila("reservar",filial,proximo);
      selecionar(proximo);
      imprimir(itens);
    }catch(e){toast.error(e instanceof Error?e.message:"Não foi possível abrir a impressão.")}
    finally{void refetch();aguardar(false)}
  }
  async function resolver(confirmar:boolean){
    if(!lote||ocupado)return;
    aguardar(true);
    try{
      await fila(confirmar?"confirmar":"liberar",filial,lote);
      selecionar(undefined);
      toast.success(confirmar?"Impressão confirmada.":"Etiquetas mantidas na fila.");
    }catch(e){
      toast.error(e instanceof Error?e.message:"Confira a fila.");
      if(e instanceof Error && e.message.includes("A fila mudou")) selecionar(undefined);
    }finally{await refetch();aguardar(false)}
  }
  return <div className="rounded-xl border">
    <button onClick={()=>abrir(!aberta)} className="w-full p-3 flex items-center justify-between gap-2 text-sm" aria-expanded={aberta}>
      <span className="font-semibold">Fila de etiquetas · {nomeFilialPiloto(filial)}</span>
      <span className={pedidos.length?"text-emerald-400 font-semibold":""}>{aberta?"Fechar":ativo?"Automática":isError?"Revisar":isLoading?"…":total(pedidos)+" · Abrir"}</span>
    </button>
    {(estacao||ativo) && <ReceberNoPC filial={filial} consultar={consultar} bloqueado={ocupado||!!lote} aoMudar={ligado=>{ativar(ligado);if(!ligado)void refetch()}}/>}
    {aberta && <div className="p-3 pt-0 space-y-3 text-sm">
      <p className="text-muted-foreground">{dica}</p>
      {ativo ? <p>Pause a recepção para operar a fila manualmente.</p> : lote ? <>
        <p role="status">Confira o papel antes de confirmar. Total de etiquetas do pedido · {total(lote.itens)}</p>
        <div className="flex flex-wrap gap-2">
          <Button disabled={ocupado} onClick={()=>resolver(true)}>Confirmar impressão</Button>
          <Button disabled={ocupado} variant="outline" onClick={()=>resolver(false)}>Manter na fila</Button>
        </div>
      </> : <>
        <div className="flex flex-wrap gap-2">
          <Button disabled={ocupado||isError||!pedidos.length||pedidos.some(p=>p.ocupada)} onClick={()=>enviar(pedidos)}>Imprimir fila ({total(pedidos)})</Button>
          <Button variant="outline" onClick={()=>refetch()}>Atualizar</Button>
        </div>
        {isError ? <p role="alert">Não foi possível consultar a fila. Tente atualizar.</p> :
          !isLoading && !pedidos.length && <p>Nenhuma etiqueta pendente.</p>}
        <div className="max-h-72 overflow-auto">
          {pedidos.map(p=><div key={p.id} className="flex items-center justify-between py-2 border-t gap-2">
            <div className="break-all">{p.modelo} · {p.cor}<div className="text-xs text-muted-foreground">{p.barcode}</div></div>
            <Button variant="outline" disabled={ocupado||p.ocupada||isError} onClick={()=>enviar([p])}>
              {p.ocupada?"Em impressão":"Imprimir "+p.quantidade}
            </Button>
          </div>)}
        </div>
        {pedidos.some(p=>p.ocupada)&&<p>Se a tela foi fechada, o pedido volta a ficar disponível em até 10 minutos. Confira o papel antes de repetir.</p>}
      </>}
    </div>}
  </div>;
}

export function ReimprimirEtiqueta({item,fechar,produtoMatriz,filial="1",novaFila=false}:{novaFila?:boolean;item:EtiquetaJ;fechar:()=>void;produtoMatriz?:string;filial?:string}){
  const [antiga,alternar]=useState(false);
  const [qtd,setQtd]=useState(String(item.quantidade));
  const [enviando,aguardar]=useState(false);
  const [pedido,confirmar]=useState<number>();
  const [erro,avisar]=useState("");
  const trava=useRef(false);
  const chave=useRef<string>();
  const valido=/^[1-9]\d{0,4}$/.test(qtd);
  let svg="";
  try{svg=svgEtiqueta(item)}catch{/* modelos antigos continuam disponíveis */}
  if(antiga || !svg) return <ModalImprimirEtiqueta open onClose={fechar} produto={{nome:item.modelo,codigoBarras:item.barcode}}/>;

  async function enviar(){
    if(!produtoMatriz || !valido || trava.current || pedido)return;
    trava.current=true;
    aguardar(true);
    avisar("");
    try{
      chave.current??=crypto.randomUUID();
      const {data,error}=await (supabase as any).rpc(novaFila?"jots_foto_filial":"reimprimir_etiqueta_matriz",{
        ...(novaFila?{_filial:filial,_dados:null,_quantidade:null}:{}),
        _produto:produtoMatriz,_etiquetas:Number(qtd),_chave:chave.current,_codigo:item.barcode
      });
      if(error?.code==="42501"){avisar("Este perfil não pode enviar etiquetas a esta filial.");return}
      if(error?.code==="22023"){avisar("Confira o cadastro na filial e o código de barras antes de tentar novamente.");return}
      if(error || !Number.isSafeInteger(data) || data<1)throw Error();
      confirmar(data);
    }catch{
      avisar("Não consegui confirmar o envio. Tente de novo aqui com o mesmo pedido para evitar duplicação.");
    }finally{
      aguardar(false);
      trava.current=false;
    }
  }
  function local(){
    if(!valido || trava.current || pedido)return;
    try{imprimir([{...item,quantidade:Number(qtd)}])} catch{toast.error("Não foi possível abrir a impressão.")}
  }
  return <Dialog open onOpenChange={o=>{if(!o&&!trava.current)fechar()}}>
    <DialogContent className="w-[94vw] max-h-[90dvh] overflow-y-auto rounded-xl">
      <DialogTitle>Etiqueta JOTS</DialogTitle>
      <DialogDescription>{[item.modelo,item.cor,item.barcode].filter(Boolean).join(" · ")}</DialogDescription>
      <div className="bg-white rounded-md" dangerouslySetInnerHTML={{__html:svg}}/>
      {pedido ? <>
        <div role="status" className="rounded-xl p-4 space-y-2 bg-emerald-950 text-emerald-100">
          <p className="font-semibold">Pedido #{pedido} na fila da {nomeFilialPiloto(filial)}</p>
          <p>{qtd} {qtd==="1"?"etiqueta":"etiquetas"} · Estoque mantido</p>
          <p className="text-sm">Confira a Elgin. Se o PC estava pausado, abra a fila desta filial e confira o pedido antes de repetir.</p>
        </div>
        <Button onClick={fechar}>Concluir</Button>
      </> : <>
        <label>Etiquetas <input className="rounded-md border px-3 py-2 w-24 bg-background" inputMode="numeric" value={qtd}
          disabled={enviando || !!chave.current} onChange={e=>setQtd(e.target.value)}/></label>
        {erro && <p role="alert" className="text-red-400">{erro}</p>}
        {produtoMatriz ? <>
          <p className="text-sm text-muted-foreground">Elgin · {nomeFilialPiloto(filial)}. Reimprimir mantém o estoque.</p>
          <Button className="min-h-12" disabled={!valido || enviando} onClick={enviar}>
            {enviando?"Enviando ao PC…":erro?"Tentar o mesmo pedido":"Enviar à Elgin do PC"}
          </Button>
          {!chave.current && <Button variant="outline" disabled={!valido} onClick={local}>Imprimir neste aparelho</Button>}
        </> : <>
          <p className="text-sm text-muted-foreground">{dica} Reimprimir mantém o estoque.</p>
          <Button disabled={!valido} onClick={local}>Imprimir</Button>
        </>}
        {!chave.current && <Button variant="outline" onClick={()=>alternar(true)}>Outros modelos de etiqueta</Button>}
      </>}
    </DialogContent>
  </Dialog>;
}
