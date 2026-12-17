import { LenteSolar } from "./components/CamposLente";
import { CategoriaFoto, LentesClip, PreviaClip } from "./components/ComplementosFoto";
import { idadePelaLente, lenteVazia, padroesArmacao } from "./lib/especificacaoFoto";
import { CLASSIFICACOES_PRODUTO } from "./data/productConstants";
import { exemplo, type Aprendizado, type Dicas, type Vetores } from "./lib/iaJots";
import { alturaVista, larguraVista, enquadrar } from "./lib/enquadramento";
import {analisarFoto, type Aparencia} from "./lib/aparencia";
import { grupoFiscal, sugestaoFiscal } from "./lib/fiscalFoto";
import { CurrencyInput } from "./components/ui/currency-input";
import {faixas,venda,resumo,dinheiro,type Precos} from "./lib/precosJ";
import { prepararLeitor } from "./lib/ocrCadastro";
import { lerComPrazo } from "./lib/leituraEmSegundoPlano";
import { conferir, tipoDaFoto } from "./lib/conferencia";
import CameraJ from "./CameraJ";
import { useEffect, useRef, useState } from "react";
import { Camera, Check, ScanLine } from "lucide-react";

import { semAro, ajustarMontagem, sugestoes } from "./lib/cadastroFoto";
import { useEscolhasPeca } from "./components/useEscolhasPeca";
import {
  vazio,
  fotoLocal,

  normalizar,
  type Ficha,
} from "./lib/cadastroFoto";

function PreviaDupla({ frente, lateral, refazer, clip }: {
  clip?:Ficha;
  frente: string; lateral: string; refazer: (passo: number) => void;
}) {
  return (
    <section className="space-y-2 mx-auto max-w-sm" aria-label="Prévia da foto dupla">
      <h2 className="font-semibold">Confira a foto do catálogo</h2>
      {clip ? <PreviaClip f={clip}/> : <div className="rounded-lg overflow-hidden bg-white">
        {[frente, lateral].map((src, i) => (
          <div key={i} className="relative overflow-hidden" style={{ aspectRatio: larguraVista + "/" + alturaVista }}>
            <img
              src={src}
              alt={i ? "Lateral no catálogo" : "Frente no catálogo"}
              className="absolute w-full h-auto top-0"
              onLoad={({ currentTarget: img }) => {
                const [, y] = enquadrar(img.naturalWidth, img.naturalHeight, i === 1);
                img.style.top = (100 * y / alturaVista) + "%";
              }}
            />
          </div>
        ))}
      </div>}
      <div className="grid grid-cols-2 gap-2">
        {["Refazer frente", "Refazer lateral"].map((texto, i) => (
          <button type="button" key={texto} onClick={() => refazer(i + 2)}
            className="rounded-lg bg-zinc-800 py-3 text-sm text-blue-300">{texto}</button>
        ))}
      </div>
    </section>
  );
}

const nova = (): Ficha => ({
  ...vazio,
  ...padroesArmacao,
  lateral: "",
  frente: "",
  haste: "",
  texto: "",
  aro: "",
  corHaste: "",
  qtd: "",
  id: "",
});
const campo =
  "block mt-1 bg-zinc-950 border border-zinc-700 rounded-xl h-12 w-full min-w-0 text-white px-2 text-base focus:border-blue-300";
const card = "space-y-4 rounded-2xl bg-zinc-900 p-4";
const medidas = [
  ["lens_size", "Olho", 30, 79],
  ["bridge_size", "Ponte", 6, 30],
  ["temple_size", "Haste", 100, 169],
] as const;

type Integracao = {
  custos?:Partial<Precos>;
  acessorio?:(voltar:()=>void)=>React.ReactNode;
  ia?: (filial:string, vetores:Vetores, sinal:AbortSignal)=>Promise<Dicas>;
  filial?:string;
  filialNome?:string; proxima?:()=>void; inativas?:Ficha[]; atualizar?:()=>Promise<unknown>; consultar?:(modelo:string,cor:string)=>Promise<boolean>; produtos:Ficha[]; podeEditar?:boolean; podeVerCusto?: boolean; celular?:boolean; cadastrar:(f:Ficha,ncm:string,pedido?:{quantidade:number;destino:"pc"|"aqui"}, treino?:Aprendizado)=>Promise<void>; abrirExistente:(id:string)=>void };
function PreviaHaste({foto, linha, reler}: {
  foto: string;
  linha?: number;
  reler: (y:number)=>void;
}) {
  const [inteira, ampliar] = useState(false);
  const imagem = useRef<HTMLImageElement>(null);
  useEffect(()=>ampliar(false), [foto]);

  return <div>
    <div className="flex items-center justify-between gap-2">
      <p id="ajuda-releitura" className="text-xs text-zinc-300">
        Toque na inscrição para reler e substituir os dados da haste.
      </p>
      <button type="button" aria-expanded={inteira} aria-controls="previa-haste"
        className="min-h-11 shrink-0 text-sm font-semibold text-blue-300"
        onClick={()=>ampliar(v=>!v)}>
        {inteira ? "Ver faixa" : "Ver foto inteira"}
      </button>
    </div>
    <button type="button" id="previa-haste" aria-label="Reler haste" aria-describedby="ajuda-releitura"
      className={"flex w-full items-center overflow-hidden rounded-xl bg-zinc-950 touch-manipulation " +
        (inteira ? "" : "aspect-[5/1] min-h-14 max-h-32")}
      onClick={e=>{
        // O leitor usa a coordenada da imagem original, inclusive na faixa central.
        const rect = imagem.current?.getBoundingClientRect();
        if (!rect?.height) return;
        const y = e.detail ? (e.clientY - rect.top) / rect.height : 0.5;
        if (y >= 0 && y <= 1) reler(y);
      }}>
      <span className="relative block w-full shrink-0">
        <img ref={imagem} className="block w-full" src={foto} alt="Referência ampliada" />
        {linha !== undefined && <span
          className="absolute inset-x-0 h-10 -translate-y-1/2 border-y-2 border-blue-400"
          style={{top: linha * 100 + "%"}}/>}
      </span>
    </button>
  </div>;
}

export default function Cadastro({integracao}:{integracao:Integracao}) {
  const onde=integracao.filialNome??"matriz";


  const [base, set] = useState(nova);
  const [acessorio,exibirAcessorio] = useState(false);
  const [abertas,abrirLentes] = useState(0);
  const [visual, sugerir] = useState<Aparencia>({});
  const [editados, marcar] = useState<Partial<Record<keyof Dicas, boolean>>>({});
  const [falhaHaste, falhou] = useState("");
  const fotos = useRef({frente:0,lateral:0,haste:0,lente:0});
  const controles = useRef<Partial<Record<"haste"|"lente",AbortController>>>({});
  const manuais = useRef(new Map<keyof typeof vazio,symbol>());
  const escolhas=useRef(new Set<string>());
  const [vetores, medir]=useState<Vetores>({});
  const [dicas, recomendar]=useState<Dicas>({});
  const [estadoIA, situacao]=useState("");
  const [ensinar, permitir]=useState(true);
  const [importando, importar] = useState(0);
  const sugerido = {
    formato: !editados.formato && !base.formato && visual.formato,
    formatoOlho: semAro(base.formato) && !editados.formatoOlho && !base.formatoOlho && visual.formato,
    aro: !semAro(base.formato) && !editados.aro && !base.aro && visual.aro,
    corHaste: !editados.corHaste && !base.corHaste && visual.corHaste,
  };
  const custoDaLinha = integracao.podeVerCusto && base.faixa ? integracao.custos?.[base.faixa] : undefined;
  const f:Ficha = {
    ...base,
    custo: integracao.podeVerCusto ? base.custo ?? custoDaLinha : undefined,
    categoriaIdade: base.categoriaIdade || idadePelaLente(base.lens_size),
    lentesExtras: base.tipo==="Clip-on" ? base.lentesExtras || [lenteVazia()] : undefined,
    formato: sugerido.formato || base.formato,
    formatoOlho: sugerido.formatoOlho || base.formatoOlho,
    aro: sugerido.aro || base.aro,
    corHaste: sugerido.corHaste || base.corHaste,
  };
  const dicasVisuais = [
    sugerido.formato && "formato", sugerido.formatoOlho && "formato do olho",
    sugerido.aro && "cor do aro", sugerido.corHaste && "cor da haste",
  ].filter(Boolean);
  const [manual, setManual] = useState<string>();
  const [solar, setSolar] = useState("");
  const sugestaoNcm = sugestaoFiscal(f.material, f.tipo, solar);
  const ncm = manual ?? sugestaoNcm;
  const ncmOk = /^[0-9]{8}$/.test(ncm);
  const [erro, avisar] = useState("");
  const [salvando, aguarde] = useState(false);
  const [pendentes, contar] = useState(0);
  const ocupado=salvando || importando>0 || abertas>0;
  const fila=useRef(Promise.resolve());
  const {avisos,principal,apoio,sugestao:combinado}=conferir(f.texto,f.textoLente||"");
  const modelo = useRef<HTMLInputElement>(null);
  const parafusada = semAro(f.formato);
  const [ok, confirmar] = useState(false);
  const [linha, pos] = useState<number>();
  const [camera, abrirCamera] = useState<{ passo: number; uma?: boolean } | null>(null);
  const rodada = useRef(0);
  function interromper() {
    rodada.current++;
    controles.current.haste?.abort();
    controles.current.lente?.abort();
  }
  useEffect(() => interromper, []);
  function pararLeituras() {
    interromper();
    contar(0);
  }
  function alterar(p: Partial<Ficha>) {
    if (p.faixa && p.faixa!==base.faixa) p={...p,custo:undefined};
    if (p.tipo==="Clip-on" && !base.lentesExtras) p={...p,lentesExtras:[lenteVazia()]};
    for (const k of Object.keys(vazio) as (keyof typeof vazio)[]) {
      if (k in p) manuais.current.set(k,Symbol());
    }
    for (const k of ["formato","formatoOlho","aro","corHaste","genero"] as const) {
      if (k in p) marcar(prev=>({...prev,[k]:true}));
    }
    if (("tipo" in p && p.tipo !== f.tipo) || ("frente" in p && !f.tipoManual)) {
      setSolar("");
      setManual(undefined);
    } else if ("material" in p && p.material !== f.material && solar !== "completo") {
      setManual(undefined);
    }
    confirmar(false);

    set((a) => ajustarMontagem({ ...a, ...p }));
  }
  const guia = useEscolhasPeca({
    celular: integracao.celular, f, solar, ncm, classe: campo,
    alterar: dados=>{
      for(const k of Object.keys(dados)) escolhas.current.add(k);
      alterar(dados);
    },
    definirSolar: valor => { setSolar(valor); setManual(undefined); alterar({}); },
  });
  function aplicar(texto:string, fonte:"haste"|"lente"="haste", foto?:string, automatica=false){
    if (!automatica) {
      fotos.current[fonte]++;
      controles.current[fonte]?.abort();
    }
    confirmar(false);
    // Copiar no momento da atualização. Mesmo uma correção apagada é intencional.
    const protegidos = new Set(manuais.current.keys());
    set(a=>{
      const h=fonte==="haste"?texto:a.texto;
      const l=fonte==="lente"?texto:a.textoLente||"";
      const {campos}=conferir(h,l);
      for(const k of protegidos) campos[k]=a[k];
      return {...a,...campos,texto:h,textoLente:l,...(foto!==undefined?{[fonte]:foto}:{})};
    });
  }
  async function carregar(tipo:"frente"|"lateral"|"haste"|"lente",file?:File|string,y?:number){
    const n=rodada.current;
    const seq=++fotos.current[tipo];
    const vigente=()=>n===rodada.current && fotos.current[tipo]===seq;
    const importacao=!!file && typeof file!=="string";
    if (importacao) importar(v=>v+1);
    let importada=false;
    contar(v=>v+1);
    avisar("");confirmar(false);
    try{
      const foto=typeof file==="string"?file:file?await fotoLocal(file):f.haste;
      if (importacao) { importar(v=>v-1); importada=true; }
      if(!vigente())return;
      if((["lateral","frente","haste","lente"] as const).some(k=>k!==tipo && f[k]===foto)){
        avisar("Escolha uma foto diferente para cada posição.");return;
      }
      alterar({[tipo]:foto});
      if(tipo==="lateral" || tipo==="frente"){
        const medidasFoto:Vetores={};
        const limpar=(v:Vetores)=>tipo==="frente"?{lateral:v.lateral}:{frente:v.frente,forma:v.forma};
        medir(limpar);
        recomendar({});
        for(const campo of tipo==="frente"?["aro","genero","formato","formatoOlho"]:["corHaste"]) escolhas.current.delete(campo);
        sugerir(prev=>tipo==="frente" ? {corHaste:prev.corHaste} : {...prev,corHaste:undefined});
        if(tipo==="frente")set(a=>a.tipoManual?a:{...a,tipo:"",sugestaoTipo:""});
        const [resultado,sugestaoTipo] = await Promise.all([
          analisarFoto(foto,tipo,medidasFoto).catch(():Aparencia=>({})),
          tipo==="frente" ? tipoDaFoto(foto).catch(()=>"") : Promise.resolve(""),
        ]);
        if(!vigente())return;
        medir(v=>({...limpar(v),...medidasFoto}));
        sugerir(prev=>tipo==="frente"
          ? {...prev,formato:resultado.formato,aro:resultado.aro}
          : {...prev,corHaste:resultado.corHaste});
        if(tipo==="frente")set(a=>a.frente!==foto?a:{...a,sugestaoTipo,tipoManual:a.tipoManual ?? !!(a.id && a.tipo),tipo:(a.tipoManual ?? !!(a.id && a.tipo))?a.tipo:sugestaoTipo});
        return;
      }
      if(tipo==="haste"){pos(y);falhou("")}
      controles.current[tipo]?.abort();
      const controle=controles.current[tipo]=new AbortController();
      // Reler por toque é uma substituição explícita. Preservar inclusive o que
      // mudar durante essa nova leitura. Na troca da foto, remover o OCR velho.
      const anteriores=new Map(manuais.current);
      if(y===undefined) aplicar("",tipo,undefined,true);
      const tarefa=fila.current.then(async()=>{
        if(!vigente())return;
        const texto=await lerComPrazo(foto,y,tipo==="lente",controle).catch(()=>"");
        if(!vigente())return;
        if(tipo==="haste" && !Object.values(conferir(texto,"").principal).some(Boolean)){
          if(y!==undefined){
            falhou("Não consegui reler. Mantive os dados anteriores.");
          }else falhou("Confira a haste e complete os campos que faltarem.");
          return;
        }
        if(y!==undefined){
          const relidos=conferir(texto,"").principal;
          for(const [k,v] of anteriores) if(relidos[k] && manuais.current.get(k)===v) manuais.current.delete(k);
        }
        aplicar(texto,tipo,undefined,true);
      });
      fila.current=tarefa.catch(()=>{});
      await tarefa;
    }catch{if(vigente())avisar("Não consegui abrir a foto. Tente novamente.")}
    finally{
      if(importacao && !importada) importar(v=>v-1);
      if(n===rodada.current) contar(v=>v-1);
    }
  }
  const [destino,setDestino]=useState<"pc"|"aqui">(integracao.celular?"pc":"aqui");
  const [copias,setCopias]=useState<string>();
  const etiquetas=copias??f.qtd;
  const valido=/^[1-9]\d{0,4}$/.test(etiquetas);
  const enviando=useRef(false);
  const chave = (p: { model: string; classificacao?: string }) =>
    normalizar(p.model) + "/" + normalizar(p.classificacao || "");
  const registros = integracao.produtos;
  const completa=!!normalizar(f.model) && /^C[0-9]{1,3}$/.test(f.classificacao);
  const repetida = completa ? registros.find((p) => p.id !== f.id && chave(p) === chave(f)) : undefined;
  const inativa = completa && !repetida && integracao.inativas?.some(p=>chave(p)===chave(f));
  const [conflito,conflitar]=useState("");
  const [semConsulta,indisponivel]=useState("");
  const [tentativa,repetir]=useState(0);
  const [alerta,exibir]=useState("");
  const modal=useRef<HTMLDialogElement>(null);
  const [verificado,verificar]=useState({chave:"",existe:false});
  const referenciaBusca=f.model.trim(), cor=f.classificacao, consultar=integracao.consultar;
  const identidade=JSON.stringify([referenciaBusca,cor]);
  const lida=!!f.haste && principal.model===f.model && principal.classificacao===cor;
  useEffect(()=>{
    indisponivel("");
    conflitar("");
    if(consultar) verificar({chave:"",existe:false});
    if(!consultar || !completa)return;
    let atual=true;
    const limite=setTimeout(()=>{if(atual) indisponivel(identidade)},6000);
    const timer=setTimeout(()=>{
      void consultar(referenciaBusca,cor).then(existe=>{if(atual){clearTimeout(limite);indisponivel("");verificar({chave:identidade,existe})}})
        .catch(()=>{if(atual) indisponivel(identidade)});
    },lida?0:450);
    return ()=>{atual=false;clearTimeout(timer);clearTimeout(limite)};
  },[consultar,identidade,referenciaBusca,cor,tentativa,completa,lida]);
  const duplicada=!!inativa || conflito===identidade || (!!consultar && verificado.chave===identidade && verificado.existe);
  const haRepeticao=!!repetida || duplicada;
  const esperando=!!consultar && completa && verificado.chave!==identidade && semConsulta!==identidade;
  const [dispensado,dispensar]=useState("");
  const ativo=haRepeticao && alerta===identidade && dispensado!==identidade;
  useEffect(()=>{
    dispensar("");
    exibir("");
  },[identidade]);
  useEffect(()=>{
    if(!haRepeticao || dispensado===identidade || salvando) return;
    const timer=setTimeout(()=>{
      abrirCamera(null);
      exibir(identidade);
    },consultar || lida ? 0 : 450);
    return ()=>clearTimeout(timer);
  },[identidade,haRepeticao,dispensado,salvando,consultar,lida]);
  useEffect(()=>{
    const el=modal.current;
    if(!ativo || !el)return;
    if(el.showModal) el.showModal();
    else el.setAttribute("open","");
    return ()=>{if(el.open)el.close?.()};
  },[ativo]);
  function corrigir(){
    dispensar(identidade);
    requestAnimationFrame(()=>{
      modelo.current?.scrollIntoView?.({block:"center",behavior:"instant"});
      if(!ocupado) modelo.current?.focus({preventScroll:true});
    });
  }
  function ajustarSaldo(){
    if(!repetida)return;
    dispensar(identidade);
    integracao.abrirExistente(repetida.id);
  }
  const catalogo = registros;

  const diverge = catalogo.some(
    (p) =>
      normalizar(p.model) === normalizar(f.model) &&
      medidas.some(([k]) => f[k] && p[k] && Number(f[k]) !== Number(p[k])),
  );
  const sugestao = sugestoes(registros, f);
  for (const k of manuais.current.keys()) delete sugestao[k];
  for (const k of Object.keys(editados) as (keyof Dicas)[]) delete sugestao[k];
  const {ia,filial}=integracao;
  useEffect(()=>{
    situacao("");
    if(!ia || !filial || !Object.values(vetores).some(Boolean) || ok) return;
    const controle=new AbortController();
    let atual=true;
    const timer=setTimeout(()=>{
      situacao("Consultando exemplos…");
      void ia(filial,vetores,controle.signal).then(resp=>{
        if(!atual)return;
        recomendar(resp);
        situacao(Object.keys(resp).length ? "Sugestões para conferir" : "Ainda faltam exemplos parecidos.");
      }).catch(()=>{if(atual)situacao("Sem conexão com a IA. Pode cadastrar normalmente.")});
    },180);
    const limite=setTimeout(()=>controle.abort(),4000);
    return ()=>{atual=false;controle.abort();clearTimeout(timer);clearTimeout(limite)};
  },[ia,filial,vetores,ok]);
  const aplicarIA:Dicas={};
  for(const k of Object.keys(dicas) as (keyof Dicas)[]){
    if(editados[k] || base[k] || escolhas.current.has(k) || dicas[k]===f[k])continue;
    if(k==="formatoOlho" && !semAro(base.formato || dicas.formato || f.formato))continue;
    if(k==="aro" && semAro(base.formato || dicas.formato || f.formato))continue;
    aplicarIA[k]=dicas[k];
  }
  const nomesIA={aro:"Aro",corHaste:"Cor da haste",formato:"Formato",formatoOlho:"Olho",genero:"Gênero"};
  const treino=ensinar && ia ? exemplo(f,vetores,escolhas.current) : undefined;
  async function guardar(imprimir=false) {
    if(enviando.current || (imprimir && !valido))return;
    if (
      ocupado ||
      !ok ||
      esperando || haRepeticao ||
      !f.lateral ||
      !f.frente ||
      !f.haste ||
      !f.faixa || !f.model.trim()
    )
      return;
    enviando.current=true;
    aguarde(true);
    avisar("");
    try {
      const item: Ficha = {
        ...f,
        marca: "J",
        ...venda(f.faixa),
        model: f.model.trim().toUpperCase(),
        id: f.id || crypto.randomUUID(),
      };
        if (!f.tipo || !ncmOk) { avisar("Confira a categoria e o código NCM."); return; }
        if(treino) await integracao.cadastrar(item,ncm,imprimir?{quantidade:Number(etiquetas),destino}:undefined,treino);
        else if(imprimir) await integracao.cadastrar(item,ncm,{quantidade:Number(etiquetas),destino});
        else await integracao.cadastrar(item, ncm);
    } catch (err) {
        if((err as {code?:string})?.code==="23505"){
          conflitar(identidade);
          dispensar("");
          void integracao.atualizar?.().catch(()=>{});
        }
        avisar((err instanceof Error ? err.message : "Não foi possível salvar.") + " As fotos continuam na ficha.");
    } finally {
      enviando.current=false;
      aguarde(false);
    }
  }
  const bloqueado=!ok || !f.faixa ||
                !f.lateral ||
                !f.frente ||
                !f.haste ||
                (!f.tipo || !ncmOk) ||
                esperando || haRepeticao ||
                ocupado;
  const leituraCompleta = (
    <details open={!f.haste}>
      <summary className="text-sm text-blue-300 py-2">Ver ou editar a leitura completa</summary>
      <p className="text-xs text-amber-200">Editar a inscrição atualiza os campos que você ainda não alterou.</p>
      <label className="block text-sm text-zinc-300">
        Texto da inscrição
        <input
          className={campo}
          value={f.texto}
          placeholder="MY4246 53□17-140 C2"
          onChange={(e) => aplicar(e.target.value)}
        />
      </label>
      {!f.haste && !f.texto && !f.model && (
        <button
          type="button"
          className="text-sm text-blue-300 min-h-10"
          onClick={() => aplicar("MY4246 53□17-140 C2")}
        >
          Testar com a referência MY4246 · C2
        </button>
      )}
      {f.lente && <>
        <label className="block text-sm">Texto da lente
          <input className={campo} value={f.textoLente||""} onChange={e=>aplicar(e.target.value,"lente")}/>
        </label>
        <button type="button" className="text-blue-300 text-sm" onClick={()=>aplicar("","lente","")}>Remover leitura da lente</button>
      </>}
    </details>
  );
  if(acessorio && integracao.acessorio) return integracao.acessorio(()=>exibirAcessorio(false));
  return (
    <div className="space-y-4">
      {haRepeticao && <div className="rounded-xl p-4 text-white bg-red-900 border-2 border-red-400" role="alert">
        <strong className="block text-xl">Produto já cadastrado</strong>
        <p className="break-all">{referenciaBusca} · {cor} · {onde==="matriz"?"Matriz":onde}</p>
        {repetida && integracao.podeEditar!==false ? <button type="button" className="font-bold underline min-h-12" onClick={ajustarSaldo}>Abrir ficha para ajustar a quantidade</button>
          : <p>{inativa?"Ficha inativa. Confira com a administração.":"Separe a peça para a administração conferir a quantidade."}</p>}
        <button type="button" className="block underline min-h-11" onClick={()=>{dispensar("");exibir(identidade)}}>Ver aviso</button>
      </div>}
      {ativo && <dialog ref={modal} role="alertdialog" aria-labelledby="titulo-repeticao" aria-describedby="instrucao-repeticao"
          onCancel={e=>{e.preventDefault();corrigir()}}
          style={{width:"min(92vw,26rem)",maxHeight:"85dvh",margin:"auto",position:"fixed",inset:0,zIndex:9999}}
          className="rounded-2xl bg-zinc-950 text-white p-0 border-2 border-red-500 backdrop:bg-black/80">
        <div className="bg-red-700 p-5">
          <h2 id="titulo-repeticao" className="text-2xl leading-tight font-bold">Produto já cadastrado</h2>
          <p className="text-xl font-semibold mt-2 break-all">{referenciaBusca} · {cor}</p>
        </div>
        <div className="p-5 space-y-3">
          <p id="instrucao-repeticao" className="text-lg">{repetida && integracao.podeEditar!==false?"Altere a quantidade na ficha da "+onde+". Confira o saldo antes de salvar.":inativa?"A ficha da "+onde+" está inativa. Confira com a administração.":consultar?"Separe esta peça e peça à administração para alterar a quantidade na matriz.":"Confira a ficha na "+onde+" antes de continuar. Atualize a lista de produtos."}</p>
          {repetida && integracao.podeEditar!==false && <button type="button" className="w-full bg-white text-black min-h-12 rounded-xl font-bold" onClick={ajustarSaldo}>Alterar quantidade</button>}
          {!repetida && integracao.proxima && <button type="button" className="w-full bg-white text-black min-h-12 rounded-xl font-bold" onClick={integracao.proxima}>Próxima armação</button>}
          <button type="button" className="w-full border border-zinc-500 min-h-12 rounded-xl font-semibold" onClick={corrigir}>Corrigir leitura</button>
        </div>
      </dialog>}
      {semConsulta===identidade && !haRepeticao && <p role="alert" className="rounded-xl bg-amber-100 text-black p-3">
        Não consegui consultar a matriz. O cadastro será conferido ao salvar. <button type="button" className="underline min-h-11" onClick={()=>repetir(x=>x+1)}>Tentar de novo</button>
      </p>}
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void guardar();
          }}
        >
          <div className="space-y-2">
            <h1 className="sr-only">Cadastro por foto</h1>
            <h2 className="font-semibold text-base">Classificação do produto</h2>
            <div role="group" aria-label="Classificação do produto" className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {CLASSIFICACOES_PRODUTO.filter(v=>v!=="Acessório" || integracao.acessorio).map(nome=>{
                const tipo=nome==="Receituário"?"Grau":nome;
                return <button type="button" key={tipo} disabled={ocupado} aria-pressed={f.tipo===tipo}
                  className="rounded-xl min-h-11 px-1 font-medium text-sm border bg-zinc-900 border-zinc-700 aria-pressed:border-blue-500 aria-pressed:bg-blue-600"
                  onClick={()=>{
                    if(tipo==="Acessório"){pararLeituras();confirmar(false);exibirAcessorio(true)}
                    else alterar({tipo,tipoManual:true});
                  }}>{nome}</button>;
              })}
            </div>
            <p className="text-sm text-zinc-300">{f.tipo==="Clip-on"?"Fotografe a armação e adicione as lentes extras abaixo.":f.tipoManual?"Salve uma ficha por cor.":f.sugestaoTipo?"Classificação sugerida pela foto de frente. Confira antes de salvar.":"A foto de frente pode sugerir receituário ou solar."}</p>
          </div>
          <fieldset disabled={salvando} className="min-w-0">
          <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-start">
          <div className="min-w-0 space-y-4">
          {camera !== null && (
            <CameraJ
              inicial={camera.passo}
              refazerUma={camera.uma}
              fechar={() => abrirCamera(null)}
              usar={(tipo, foto) => void carregar(tipo, foto)}
            />
          )}
          <button
            type="button"
            disabled={salvando}
            className="flex justify-center gap-2 items-center rounded-xl w-full py-4 bg-blue-600 text-white font-semibold"
            onClick={() => {
              prepararLeitor();
              abrirCamera({ passo: !f.haste ? 0 : !f.frente ? (f.lente?2:1) : !f.lateral ? 3 : 0 });
            }}
          >
            <Camera size={20} />
            Câmera guiada
          </button>

            <div className="grid grid-cols-2 gap-3">
              {(["haste", "lente", "frente", "lateral"] as const).map((k, i) => (
                <label
                  key={k}
                  className={
                    "relative rounded-2xl bg-zinc-900 p-2 cursor-pointer text-center focus-within:ring-2 ring-blue-300 " +
                    "min-w-0"
                  }
                >
                  <span className="block text-sm font-semibold my-1">
                    {
                      [
                        "1 · Haste com C", "2 · Lente opcional", "3 · Frente", "4 · Lateral",
                      ][i]
                    }
                  </span>
                  <span
                    className={
                      "flex items-center justify-center rounded-xl bg-zinc-950 overflow-hidden text-blue-300 " +
                      (i < 2 ? "h-16" : "aspect-[4/3]")
                    }
                  >
                    {f[k] ? (
                      <img
                        className="w-full h-full object-contain"
                        alt={k}
                        src={f[k]}
                      />
                    ) : i < 2 ? (
                      <ScanLine size={32} />
                    ) : (
                      <Camera size={30} />
                    )}
                  </span>
                  <span className="block py-2 text-sm text-blue-300">
                    {f[k] ? "Trocar foto" : "Tirar ou escolher"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    aria-label={"Foto da " + k}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) void carregar(k, file);
                    }}
                  />
                </label>
              ))}
            </div>
            {f.tipo==="Solar" && <LenteSolar tipo={f.tipoLente} polarizado={f.polarizado}
              classe={campo} mudar={alterar}/>}
            {f.tipo==="Clip-on" && f.lentesExtras && <LentesClip lentes={f.lentesExtras}
              ocupado={ocupado} classe={campo} esperar={delta=>{abrirLentes(n=>n+delta);confirmar(false)}}
              alterar={lentesExtras=>alterar({lentesExtras})}/>}
            {f.frente && f.lateral && (
              <PreviaDupla frente={f.frente} lateral={f.lateral}
                clip={f.tipo==="Clip-on" && f.lentesExtras?.some(l=>l.foto) ? f : undefined}
                refazer={passo => abrirCamera({ passo, uma: true })} />
            )}
            {pendentes>0 && <div className="flex items-center gap-2 rounded-xl bg-blue-950 p-3 text-sm text-blue-100">
              <span role="status">{importando ? "Abrindo foto…" : "Lendo as fotos. Já pode digitar."}</span>
              {!importando && <button type="button" onClick={pararLeituras} className="ml-auto min-h-11 font-semibold underline">Parar leitura</button>}
            </div>}
            {f.haste ? (
              <PreviaHaste foto={f.haste} linha={linha} reler={y=>void carregar("haste",undefined,y)}/>
            ) : (
              <p className="text-sm text-zinc-400">
                Fotografe a haste na horizontal e de perto, incluindo o modelo e
                o C da cor.
              </p>
            )}
            <section className={card}>
              <h2 className="font-semibold">Dados da peça</h2>
              {!f.haste && leituraCompleta}
              {!pendentes && f.haste && (falhaHaste || !f.model || !f.classificacao || !f.lens_size || !f.bridge_size || !f.temple_size) &&
                <p role="status" className="text-sm text-amber-200">
                  {falhaHaste || (!f.model && !f.classificacao
                    ? "Não identifiquei a haste. Toque na inscrição para reler."
                    : "Leitura parcial. Confira os dados e complete o que estiver na haste.")}
                </p>}
              {!pendentes && f.lente && !apoio.model && <p className="text-sm text-amber-200">Confira a inscrição da lente.</p>}
              {!!avisos.length && <div className="bg-amber-950 rounded-xl p-3 text-amber-100 text-sm">
                <strong>Confira os campos abaixo</strong>
                {avisos.map(a=><p key={a}>{a}</p>)}
                <p className="mt-2">Confira a leitura e confirme no fim da ficha.</p>
                {combinado && <button type="button" className="mt-3 w-full rounded-xl border border-amber-200 p-3 aria-pressed:bg-amber-100 aria-pressed:text-black" aria-pressed={normalizar(f.model)===combinado}
                  onClick={()=>alterar({model:combinado})}>Combinar leituras · {combinado}</button>}
                {principal.model && apoio.model && normalizar(principal.model)!==normalizar(apoio.model) &&
                  <div className="grid grid-cols-2 gap-2 mt-3">
                    {([["Haste",principal.model],["Lente",apoio.model]] as const).map(([origem,valor])=>
                      <button key={origem} type="button" aria-pressed={normalizar(f.model)===normalizar(valor)}
                        className="rounded-xl border border-amber-200/50 p-2 aria-pressed:bg-amber-100 aria-pressed:text-black"
                        onClick={()=>alterar({model:valor})}>{origem}<strong className="block font-mono text-base break-all">{valor}</strong></button>)}
                  </div>}
              </div>}
              <div className="grid grid-cols-3 gap-2 text-sm text-zinc-300">
                <div className="col-span-2">
                  <label htmlFor="modelo-j">Modelo</label>
                  <div className="relative">
                    <input id="modelo-j" ref={modelo} required maxLength={32} pattern=".*\S.*"
                      autoComplete="off" autoCorrect="off" autoCapitalize="characters" spellCheck={false}
                      className={campo+" pr-11 font-mono uppercase"} value={f.model}
                      onChange={e=>alterar({model:e.target.value})}
                      onBlur={e=>{if(e.target.value!==e.target.value.toUpperCase().trim()) alterar({model:e.target.value.toUpperCase().trim()})}}/>
                    {f.model && <button type="button" aria-label="Limpar modelo"
                      className="absolute inset-y-0 right-0 w-11 text-2xl"
                      onMouseDown={e=>e.preventDefault()}
                      onClick={()=>{alterar({model:""});modelo.current?.focus()}}>×</button>}
                  </div>
                </div>
                <label>
                  Código C
                  <input
                    required
                    pattern="C[0-9]{1,3}"
                    placeholder="C2"
                    className={campo}
                    value={f.classificacao}
                    onChange={(e) =>
                      alterar({
                        classificacao: e.target.value
                          .toUpperCase()
                          .replace(/[ -]/g, "")
                          .replace(/^([0-9])/, "C$1"),
                      })
                    }
                  />
                </label>
                {medidas.map(([k, n, min, max]) => (
                  <label key={k}>
                    {n} (mm)
                    <input
                      type="number"
                      inputMode="numeric"
                      min={min}
                      max={max}
                      className={campo}
                      value={f[k]}
                      onChange={(e) => alterar({ [k]: e.target.value })}
                    />
                  </label>
                ))}
              </div>
              <p className="text-xs text-zinc-400">
                Se a haste não informar uma medida, deixe o campo vazio.
              </p>
              <CategoriaFoto medida={f.lens_size} manual={base.categoriaIdade}
                mudar={categoriaIdade=>alterar({categoriaIdade})}/>
              {f.haste && leituraCompleta}
              {Object.keys(sugestao).length > 0 && (
                <button
                  type="button"
                  className="rounded-xl text-sm text-left bg-blue-950 text-blue-200 p-3"
                  onClick={() => alterar({...sugestao,...(sugestao.tipo?{tipoManual:true}:{})})}
                >
                  Mesmo modelo em outra cor · Usar nos campos vazios ·{" "}
                  {Object.entries(sugestao)
                    .map(
                      ([k, v]) =>
                        (medidas.find(([m]) => m === k)?.[1] || "") + " " + v,
                    )
                    .join(" · ")}
                </button>
              )}
              {esperando && <p role="status">Consultando a matriz…</p>}
              {haRepeticao && <button type="button" className="w-full bg-red-700 text-white p-3 font-bold rounded-xl" onClick={()=>{dispensar("");exibir(identidade)}}>Produto já cadastrado · Ver aviso</button>}
              {diverge && (
                <p className="text-sm text-amber-200">
                  Há medidas diferentes para este modelo na {onde}. Confira a
                  haste.
                </p>
              )}
            </section>
          </div>
          <div className="min-w-0 space-y-4">
            <section className={card}>
              <h2 className="font-semibold">Detalhes da peça</h2>
              {ia && (f.frente || f.lateral) && <aside className="rounded-xl border border-blue-400/40 bg-blue-950/50 p-3 text-sm space-y-2">
                <strong className="text-blue-200">IA JOTS · {onde==="matriz"?"Matriz":onde}</strong>
                {estadoIA && <p role="status">{Object.keys(dicas).length && !Object.keys(aplicarIA).length ? "Confira os campos preenchidos abaixo." : estadoIA}</p>}
                {!ok && Object.keys(aplicarIA).length>0 && <button type="button" className="text-left rounded-lg w-full p-3 bg-blue-600"
                  onClick={()=>alterar(aplicarIA)}>
                  {(Object.keys(aplicarIA) as (keyof Dicas)[]).map(k=><span className="block" key={k}>{nomesIA[k]} · {aplicarIA[k]}</span>)}
                  <strong className="block mt-2">Usar sugestões</strong>
                </button>}
                <label className="flex gap-2 items-center min-h-11">
                  <input type="checkbox" className="size-5 accent-blue-500 shrink-0" checked={ensinar} onChange={e=>permitir(e.target.checked)} />
                  Ensinar a IA com minhas escolhas ao salvar
                </label>
                <p className="text-xs text-zinc-300">Escolha ou corrija o formato, o gênero e as cores. A IA aprende com os detalhes que conseguiu medir na foto.</p>
              </aside>}
              <div className="space-y-2">
                <h3>Linha de venda · uso interno</h3>
                <div className={"grid grid-cols-2 gap-2 rounded-xl " + (!f.faixa ? "ring-2 ring-red-400 ring-offset-2 ring-offset-zinc-900" : "")}>
                  {faixas.map(g=><button key={g} type="button" aria-pressed={f.faixa===g} onClick={()=>alterar({faixa:g})}
                   className="rounded-xl py-3 font-semibold bg-zinc-800 aria-pressed:bg-blue-600 aria-pressed:text-white">{g}</button>)}
                </div>
                <p className={f.faixa ? "text-sm text-zinc-300" : "pt-1 text-sm text-red-300"}>{f.faixa?resumo(f.faixa):"Escolha uma linha para salvar."}</p>
                {integracao.podeVerCusto && f.faixa && !!f.custo && <p aria-live="polite" className="text-sm text-emerald-300">
                  {base.custo===undefined ? "Custo sugerido" : "Custo manual"} · {dinheiro(f.custo)}
                </p>}
                {!f.tipo && f.frente && !pendentes && <p className="text-sm text-red-300">Escolha a classificação no início da ficha.</p>}
              </div>
              <div className="grid grid-cols-2 gap-2 text-sm">
                {guia.campo("material")}
                {<label>
                  Código NCM *
                  <input ref={guia.codigo} inputMode="numeric" required pattern="[0-9]{8}" placeholder="8 dígitos"
                    className={campo + (f.tipo && !ncmOk ? " ring-2 ring-red-400" : "")}
                    value={ncm} aria-describedby="ajuda-ncm"
                    onChange={e=>{setManual(e.target.value.replace(/[^0-9]/g,"").slice(0,8));alterar({})}} />
                </label>}
                {f.tipo==="Solar" && guia.campo("solar")}
                {<div id="ajuda-ncm" className={"col-span-2 text-sm "+(f.tipo && !ncmOk?"text-red-300":"text-zinc-300")}>
                  {manual !== undefined
                    ? ncmOk ? "NCM informado manualmente." : "Informe os 8 dígitos do NCM."
                    : sugestaoNcm
                      ? "NCM sugerido · " + (solar==="completo" ? "Óculos de sol" : grupoFiscal(f.material)?.material) + ". Confira antes de salvar."
                      : f.tipo==="Clip-on" ? "Informe os 8 dígitos do NCM do clip-on."
                      : f.tipo==="Solar" && !solar ? "Confirme o produto ou preencha o NCM."
                      : !f.tipo || !f.material ? "Escolha a categoria e o material para receber a sugestão."
                      : "Material sem sugestão. Informe o NCM nesta ficha."}
                  {manual !== undefined && sugestaoNcm &&
                    <button type="button" className="block min-h-11 text-blue-300 underline"
                      onClick={()=>{setManual(undefined);alterar({})}}>Usar sugestão · {sugestaoNcm}</button>}
                </div>}
                {guia.campo("formato")}
                {guia.campo("genero")}
              </div>
              <div className="grid grid-cols-2 gap-2 text-sm">
                {guia.campo(parafusada ? "formatoOlho" : "aro")}
                {guia.campo("corHaste")}
              </div>
              <div className="grid grid-cols-2 gap-2 text-sm border-t border-zinc-700 pt-3">
                <div className="col-span-2">{guia.campo("materialHaste")}</div>
                {guia.campo("tipoHaste")}
                {guia.campo("ponteArmacao")}
              </div>
              {guia.seletor}
              {dicasVisuais.length>0 && <p role="status" className="text-sm text-blue-200">
                Confira as sugestões da foto ({dicasVisuais.join(", ")}).
              </p>}
              <label className="block text-sm">
                Quantidade {f.classificacao && "· " + f.classificacao}
                <input ref={guia.quantidade}
                  required
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="99999"
                  className={campo}
                  value={f.qtd}
                  onChange={(e) => {setCopias(undefined); alterar({ qtd: e.target.value });}}
                />
              </label>
              {integracao.podeVerCusto && <div className="text-sm">
                <label className="block">
                  Custo unitário (R$) · {custoDaLinha ? (base.custo === undefined ? "sugerido" : "manual") : "opcional"}
                  <CurrencyInput className={campo} value={f.custo || 0} onValueChange={custo=>alterar({custo})} />
                </label>
                {!!custoDaLinha && base.custo!==undefined && <button type="button" className="mt-1 min-h-10 text-blue-300"
                  onClick={()=>alterar({custo:undefined})}>Usar custo da linha {f.faixa}</button>}
              </div>}
            </section>
            {<section className={card}>
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="etiquetas" className="font-semibold">Etiquetas</label>
                <input id="etiquetas" inputMode="numeric" className={campo+" !w-24 text-center"}
                  value={etiquetas} placeholder="0" onChange={e=>setCopias(e.target.value)} />
              </div>
              <p className="text-sm text-zinc-300">Uma por peça. Alterar as etiquetas mantém a quantidade em estoque.</p>
              {!consultar && <div className="grid grid-cols-2 gap-2">
                {(["pc","aqui"] as const).map(d=><button type="button" key={d} aria-pressed={destino===d}
                  onClick={()=>setDestino(d)} className={"rounded-xl min-h-12 text-sm font-semibold "+(destino===d?"bg-blue-600 text-white":"bg-zinc-800")}>
                  {d==="pc"?"Fila da "+onde:"Neste aparelho"}</button>)}
              </div>}
              <p className="text-sm text-zinc-300">{destino==="pc"?"Para imprimir sem clicar, abra o atalho da Elgin no PC e ative “Receber do celular” em Produtos. Se estiver desligado, o pedido fica na fila da "+onde+".":"Após salvar, confirme a impressão com todas as páginas e 1 cópia."}</p>
              {!valido && etiquetas!==f.qtd && <p role="alert" className="text-red-300">Informe de 1 a 99.999 etiquetas ou cadastre sem imprimir.</p>}
            </section>}
            <label className="flex items-center gap-3 text-sm">
              <input
                type="checkbox"
                className="size-5 accent-blue-600 shrink-0"
                checked={ok}
                disabled={importando>0 || abertas>0}
                onChange={(e) => {
                  if(e.target.checked) pararLeituras();
                  confirmar(e.target.checked);
                }}
              />
              Conferi as fotos, as leituras, a categoria, o NCM e a quantidade.
            </label>
            {erro && (
              <p role="alert" className="text-amber-200">
                {erro}
              </p>
            )}
            {<button type="button" disabled={bloqueado || !valido}
              onClick={e=>{if(e.currentTarget.form?.reportValidity()) void guardar(true)}}
              className="w-full rounded-xl py-4 px-2 bg-blue-600 font-semibold text-white disabled:opacity-50">
              {ocupado?"Aguarde…":(destino==="pc"?"Cadastrar e enviar":"Cadastrar e imprimir")+
                (valido?" "+etiquetas:"")+" etiqueta"+(etiquetas==="1"?"":"s")+(destino==="pc"?" ao PC":"")}
            </button>}
            <button type="submit" disabled={bloqueado}
              className="w-full rounded-xl py-4 font-semibold disabled:opacity-50 border border-zinc-600">
              {ocupado ? "Aguarde…" : "Cadastrar na "+onde}
              {!ocupado && <span> sem imprimir</span>}
            </button>
          </div>
          </div>
          </fieldset>
        </form>
    </div>
  );
}
