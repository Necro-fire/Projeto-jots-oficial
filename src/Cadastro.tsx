import {analisarFoto, type Aparencia} from "./lib/aparencia";
import { grupoFiscal, sugestaoFiscal } from "./lib/fiscalFoto";
import { CurrencyInput } from "./components/ui/currency-input";
import {faixas,venda,resumo} from "./lib/precosJ";
import { conferir, tipoDaFoto } from "./lib/conferencia";
import CameraJ from "./CameraJ";
import { useEffect, useRef, useState } from "react";
import { Camera, Check, ScanLine } from "lucide-react";

import { semAro, ajustarMontagem, sugestoes } from "./lib/cadastroFoto";
import {

  TODAS_CORES,
  GENEROS,
  MATERIAIS_ARO,
  ESTILOS,
} from "./data/productConstants";
import {
  vazio,
  fotoLocal,

  normalizar,
  lerFoto,
  type Ficha,
} from "./lib/cadastroFoto";

const nova = (): Ficha => ({
  ...vazio,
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
  "block mt-1 bg-zinc-950 border border-zinc-700 rounded-xl h-12 w-full min-w-0 text-white px-2 text-base focus:border-emerald-300";
const card = "space-y-4 rounded-2xl bg-zinc-900 p-4";
const medidas = [
  ["lens_size", "Olho", 30, 79],
  ["bridge_size", "Ponte", 6, 30],
  ["temple_size", "Haste", 100, 169],
] as const;

type Integracao = { produtos:Ficha[]; podeVerCusto?: boolean; filialNome?: string; celular?:boolean; cadastrar:(f:Ficha,ncm:string,pedido?:{quantidade:number;destino:"pc"|"aqui"})=>Promise<void>; abrirExistente:(id:string)=>void };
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
        className="min-h-11 shrink-0 text-sm font-semibold text-emerald-300"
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
          className="absolute inset-x-0 h-10 -translate-y-1/2 border-y-2 border-emerald-400"
          style={{top: linha * 100 + "%"}}/>}
      </span>
    </button>
  </div>;
}

export default function Cadastro({integracao}:{integracao:Integracao}) {
  const onde = integracao.filialNome ?? "matriz";


  const [base, set] = useState(nova);
  const [visual, sugerir] = useState<Aparencia>({});
  const [editados, marcar] = useState<Partial<Record<keyof Aparencia|"formatoOlho", boolean>>>({});
  const [falhaHaste, falhou] = useState("");
  const fotos = useRef({frente:0,lateral:0});
  const sugerido = {
    formato: !editados.formato && !base.formato && visual.formato,
    formatoOlho: semAro(base.formato) && !editados.formatoOlho && !base.formatoOlho && visual.formato,
    aro: !semAro(base.formato) && !editados.aro && !base.aro && visual.aro,
    corHaste: !editados.corHaste && !base.corHaste && visual.corHaste,
  };
  const f:Ficha = {
    ...base,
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
  const ocupado=salvando || pendentes>0;
  const fila=useRef(Promise.resolve());
  const {avisos,principal,apoio,sugestao:combinado}=conferir(f.texto,f.textoLente||"");
  const modelo = useRef<HTMLInputElement>(null);
  const parafusada = semAro(f.formato);
  const [ok, confirmar] = useState(false);
  const [linha, pos] = useState<number>();
  const [camera, abrirCamera] = useState<number | null>(null);
  const rodada = useRef(0);
  useEffect(() => {
    return () => {
      rodada.current++;
    };
  }, []);
  function alterar(p: Partial<Ficha>) {
    for (const k of ["formato","formatoOlho","aro","corHaste"] as const) {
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
  function aplicar(texto:string, fonte:"haste"|"lente"="haste", foto?:string){
    confirmar(false);

    set(a=>{
      const h=fonte==="haste"?texto:a.texto;
      const l=fonte==="lente"?texto:a.textoLente||"";
      const {campos}=conferir(h,l);
      return {...a,...campos,texto:h,textoLente:l,...(foto!==undefined?{[fonte]:foto}:{})};
    });
  }
  async function carregar(tipo:"frente"|"lateral"|"haste"|"lente",file?:File|string,y?:number){
    const n=rodada.current;
    const seq=tipo==="lateral" || tipo==="frente" ? ++fotos.current[tipo] : 0;
    contar(v=>v+1);
    avisar("");confirmar(false);
    try{
      const foto=typeof file==="string"?file:file?await fotoLocal(file):f.haste;
      if(n!==rodada.current || ((tipo==="frente" || tipo==="lateral") && fotos.current[tipo]!==seq))return;
      if((["lateral","frente","haste","lente"] as const).some(k=>k!==tipo && f[k]===foto)){
        avisar("Escolha uma foto diferente para cada posição.");return;
      }
      alterar({[tipo]:foto});
      if(tipo==="lateral" || tipo==="frente"){
        const [resultado,sugestaoTipo] = await Promise.all([
          analisarFoto(foto,tipo).catch(():Aparencia=>({})),
          tipo==="frente" ? tipoDaFoto(foto).catch(()=>"") : Promise.resolve(""),
        ]);
        if(n!==rodada.current || fotos.current[tipo]!==seq)return;
        sugerir(prev=>tipo==="frente"
          ? {...prev,formato:resultado.formato,aro:resultado.aro}
          : {...prev,corHaste:resultado.corHaste});
        if(tipo==="frente")set(a=>a.frente!==foto?a:{...a,sugestaoTipo,tipoManual:a.tipoManual ?? !!(a.id && a.tipo),tipo:(a.tipoManual ?? !!(a.id && a.tipo))?a.tipo:sugestaoTipo});
        return;
      }
      if(tipo==="haste"){pos(y);falhou("")}
      const tarefa=fila.current.then(async()=>{
        if(n!==rodada.current)return;
        const img=new Image();img.src=foto;
        let timer:number|undefined;
        let texto="", falha="";
        try{
          await img.decode();
          texto=await Promise.race([lerFoto(img,y),new Promise<never>((_,reject)=>{timer=window.setTimeout(reject,35000)})]);
        }catch{ falha="A leitura automática não terminou. Toque na faixa para tentar de novo."; }
        finally{clearTimeout(timer)}
        if(n!==rodada.current)return;
        if(tipo==="haste") {
          const vazio = !Object.values(conferir(texto,"").principal).some(Boolean);
          if (vazio && y!==undefined) {
            falhou("Não consegui reler. Mantive os dados anteriores.");
            return;
          }
          falhou(falha);
        }
        aplicar(texto,tipo);
      });
      fila.current=tarefa.catch(()=>{});
      await tarefa;
    }catch{avisar("Não consegui abrir a foto. Tente novamente.")}
    finally{contar(v=>v-1)}
  }
  const [destino,setDestino]=useState<"pc"|"aqui">(integracao.celular?"pc":"aqui");
  const [copias,setCopias]=useState<string>();
  const etiquetas=copias??f.qtd;
  const valido=/^[1-9]\d{0,4}$/.test(etiquetas);
  const enviando=useRef(false);
  const chave = (p: { model: string; classificacao?: string }) =>
    normalizar(p.model) + "/" + normalizar(p.classificacao || "");
  const registros = integracao.produtos;
  const repetida = registros.find((p) => p.id !== f.id && chave(p) === chave(f));
  const catalogo = registros;
  const existente = catalogo.some((p) => chave(p) === chave(f));
  const diverge = catalogo.some(
    (p) =>
      normalizar(p.model) === normalizar(f.model) &&
      medidas.some(([k]) => f[k] && p[k] && Number(f[k]) !== Number(p[k])),
  );
  const sugestao = sugestoes(registros, f);
  async function guardar(imprimir=false) {
    if(enviando.current || (imprimir && !valido))return;
    if (
      ocupado ||
      !ok ||
      repetida ||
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
        if(imprimir) await integracao.cadastrar(item,ncm,{quantidade:Number(etiquetas),destino});
        else await integracao.cadastrar(item, ncm);
    } catch (err) {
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
                !!repetida ||
                ocupado;
  const leituraCompleta = (
    <details open={!f.haste}>
      <summary className="text-sm text-emerald-300 py-2">Ver ou editar a leitura completa</summary>
      <p className="text-xs text-amber-200">Editar a inscrição recalcula modelo, cor e medidas.</p>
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
          className="text-sm text-emerald-300 min-h-10"
          onClick={() => aplicar("MY4246 53□17-140 C2")}
        >
          Testar com a referência MY4246 · C2
        </button>
      )}
      {f.lente && <>
        <label className="block text-sm">Texto da lente
          <input className={campo} value={f.textoLente||""} onChange={e=>aplicar(e.target.value,"lente")}/>
        </label>
        <button type="button" className="text-emerald-300 text-sm" onClick={()=>aplicar("","lente","")}>Remover leitura da lente</button>
      </>}
    </details>
  );
  return (
    <div className="space-y-4">
      {repetida && <div role="alert" className="sticky top-0 z-30 rounded-xl bg-red-950 text-white p-4">
        <strong>{repetida.model} · {repetida.classificacao} já está na {onde}.</strong>
        <button type="button" className="block underline min-h-11" onClick={()=>integracao.abrirExistente(repetida.id)}>Abrir ficha para ajustar a quantidade</button>
      </div>}
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void guardar();
          }}
        >
          <div>
            <h1 className="text-2xl font-bold">
              {f.id ? "Editar cadastro" : "Cadastro por foto"}
            </h1>
            <p className="mt-1 text-sm text-zinc-300">
              Salve uma ficha por cor. A frente e a lateral são unidas automaticamente nos novos cadastros.
            </p>
          </div>

          {camera !== null && (
            <CameraJ
              inicial={camera}
              fechar={() => abrirCamera(null)}
              usar={(tipo, foto) => void carregar(tipo, foto)}
            />
          )}
          <button
            type="button"
            disabled={ocupado}
            className="flex justify-center gap-2 items-center rounded-xl w-full py-4 bg-emerald-300 text-black font-semibold"
            onClick={() =>
              abrirCamera(!f.haste ? 0 : !f.frente ? (f.lente?2:1) : !f.lateral ? 3 : 0)
            }
          >
            <Camera size={20} />
            Câmera guiada
          </button>
          <fieldset disabled={ocupado} className="min-w-0 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              {(["haste", "lente", "frente", "lateral"] as const).map((k, i) => (
                <label
                  key={k}
                  className={
                    "relative rounded-2xl bg-zinc-900 p-2 cursor-pointer text-center focus-within:ring-2 ring-emerald-300 " +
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
                      "flex items-center justify-center rounded-xl bg-zinc-950 overflow-hidden text-emerald-300 " +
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
                  <span className="block py-2 text-sm text-emerald-300">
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
            {pendentes>0 && <p role="status" className="text-emerald-300">Analisando as fotos…</p>}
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
                      onBlur={e=>alterar({model:e.target.value.toUpperCase().trim()})}/>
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
              {f.haste && leituraCompleta}
              {Object.keys(sugestao).length > 0 && (
                <button
                  type="button"
                  className="rounded-xl text-sm text-left bg-emerald-950 text-emerald-200 p-3"
                  onClick={() => alterar(sugestao)}
                >
                  Aproveitar campos vazios de outra cor já conferida ·{" "}
                  {Object.entries(sugestao)
                    .map(
                      ([k, v]) =>
                        (medidas.find(([m]) => m === k)?.[1] || "") + " " + v,
                    )
                    .join(" · ")}
                </button>
              )}
              {existente && (
                <p className="text-sm text-amber-200">
                  Modelo e código já aparecem na {onde}. Confira se é
                  uma reposição.
                </p>
              )}
              {diverge && (
                <p className="text-sm text-amber-200">
                  Há medidas diferentes para este modelo na {onde}. Confira a
                  haste.
                </p>
              )}
            </section>
            <section className={card}>
              <h2 className="font-semibold">Detalhes da peça</h2>
              <div className="space-y-2">
                <h3>Linha de venda · uso interno</h3>
                <div className={"grid grid-cols-2 gap-2 rounded-xl " + (!f.faixa ? "ring-2 ring-red-400 ring-offset-2 ring-offset-zinc-900" : "")}>
                  {faixas.map(g=><button key={g} type="button" aria-pressed={f.faixa===g} onClick={()=>alterar({faixa:g})}
                   className="rounded-xl py-3 font-semibold bg-zinc-800 aria-pressed:bg-emerald-300 aria-pressed:text-black">{g}</button>)}
                </div>
                <p className={f.faixa ? "text-sm text-zinc-300" : "pt-1 text-sm text-red-300"}>{f.faixa?resumo(f.faixa):"Escolha uma linha para salvar."}</p>
                <h3>Categoria</h3>
                {!f.tipo && f.frente && !pendentes && <p className="text-sm text-red-300">Escolha a categoria para sugerir o NCM.</p>}
                <div className="grid grid-cols-2 gap-2">
                  {["Grau","Solar"].map(t=><button key={t} type="button" aria-pressed={f.tipo===t}
                    onClick={()=>alterar({tipo:t,tipoManual:true})}
                    className={"rounded-xl min-h-12 font-semibold "+(f.tipo===t?"bg-emerald-300 text-black":"bg-zinc-800")}>
                    {t==="Grau"?"Receituário":"Solar"}</button>)}
                </div>
                <p className="text-sm text-zinc-300">{f.tipoManual?"Escolha manual.":f.sugestaoTipo?"Sugestão pela foto de frente. Confira antes de salvar.":f.frente?"Confira a categoria. Use Solar também para Night Drive.":"Fotografe de frente sobre fundo claro para receber uma sugestão."}</p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <label>Material
                  <select value={f.material || ""} className={campo} onChange={e=>alterar({material:e.target.value})}>
                    <option value="">A conferir</option>
                    {[...MATERIAIS_ARO,"Plástico"].map(v=><option key={v}>{v}</option>)}
                  </select>
                </label>
                {<label>
                  Código NCM *
                  <input inputMode="numeric" required pattern="[0-9]{8}" placeholder="8 dígitos"
                    className={campo + (f.tipo && !ncmOk ? " ring-2 ring-red-400" : "")}
                    value={ncm} aria-describedby="ajuda-ncm"
                    onChange={e=>{setManual(e.target.value.replace(/[^0-9]/g,"").slice(0,8));alterar({})}} />
                </label>}
                {f.tipo==="Solar" && <label className="col-span-2">
                  Produto para o NCM
                  <select className={campo} value={solar} onChange={e=>{
                    setSolar(e.target.value); setManual(undefined); alterar({});
                  }}>
                    <option value="">Escolher ou informar o NCM acima</option>
                    <option value="armacao">Só a armação</option>
                    <option value="completo">Óculos de sol completos</option>
                  </select>
                </label>}
                {<div id="ajuda-ncm" className={"col-span-2 text-sm "+(f.tipo && !ncmOk?"text-red-300":"text-zinc-300")}>
                  {manual !== undefined
                    ? ncmOk ? "NCM informado manualmente." : "Informe os 8 dígitos do NCM."
                    : sugestaoNcm
                      ? "NCM sugerido · " + (solar==="completo" ? "Óculos de sol" : grupoFiscal(f.material)?.material) + ". Confira antes de salvar."
                      : f.tipo==="Solar" && !solar ? "Confirme o produto ou preencha o NCM."
                      : !f.tipo || !f.material ? "Escolha a categoria e o material para receber a sugestão."
                      : "Material sem sugestão. Informe o NCM nesta ficha."}
                  {manual !== undefined && sugestaoNcm &&
                    <button type="button" className="block min-h-11 text-emerald-300 underline"
                      onClick={()=>{setManual(undefined);alterar({})}}>Usar sugestão · {sugestaoNcm}</button>}
                </div>}
                {(
                  [
                    ["formato", "Formato", ESTILOS],
                    ["genero", "Gênero", GENEROS],
                  ] as const
                ).map(([k, n, valores]) => (
                  <label key={k}>
                    {n}
                    <select
                      className={campo}
                      value={f[k] || ""}
                      onChange={(e) => alterar({ [k]: e.target.value })}
                    >
                      <option value="">A conferir</option>
                      {valores.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2 text-sm">
                {parafusada && <label>Formato do olho
                  <select className={campo} required value={f.formatoOlho || ""}
                    onChange={e=>alterar({formatoOlho:e.target.value})}>
                    <option value="">Escolher</option>
                    {ESTILOS.filter(v=>!semAro(v) && v!=="Fio de Nylon").map(v=><option key={v}>{v}</option>)}
                  </select>
                </label>}
                {(["aro", "corHaste"] as const).map((k, i) => k==="aro" && parafusada ? null : (
                  <label key={k}>
                    {i ? "Cor da haste" : "Cor do aro"}
                    <select
                      className={campo}
                      required
                      value={f[k]}
                      onChange={(e) => alterar({ [k]: e.target.value })}
                    >
                      <option value="">Escolher</option>
                      {TODAS_CORES.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              {dicasVisuais.length>0 && <p role="status" className="text-sm text-emerald-200">
                Confira as sugestões da foto ({dicasVisuais.join(", ")}).
              </p>}
              <label className="block text-sm">
                Quantidade {f.classificacao && "· " + f.classificacao}
                <input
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
              {integracao.podeVerCusto && <label className="block text-sm">
                Custo unitário (R$) · opcional
                <CurrencyInput className={campo} value={f.custo || 0} onValueChange={custo=>alterar({custo})} />
              </label>}
            </section>
            {<section className={card}>
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="etiquetas" className="font-semibold">Etiquetas</label>
                <input id="etiquetas" inputMode="numeric" className={campo+" !w-24 text-center"}
                  value={etiquetas} placeholder="0" onChange={e=>setCopias(e.target.value)} />
              </div>
              <p className="text-sm text-zinc-300">Uma por peça. Alterar as etiquetas mantém a quantidade em estoque.</p>
              <div className="grid grid-cols-2 gap-2">
                {(["pc","aqui"] as const).map(d=><button type="button" key={d} aria-pressed={destino===d}
                  onClick={()=>setDestino(d)} className={"rounded-xl min-h-12 text-sm font-semibold "+(destino===d?"bg-emerald-300 text-black":"bg-zinc-800")}>
                  {d==="pc"?"Fila da "+onde:"Neste aparelho"}</button>)}
              </div>
              <p className="text-sm text-zinc-300">{destino==="pc"?"No PC da Elgin, ative “Receber do celular” em Produtos antes de enviar. Se estiver desligado, o pedido fica na fila da "+onde+".":"Após salvar, confirme a impressão com todas as páginas e 1 cópia."}</p>
              {!valido && etiquetas!==f.qtd && <p role="alert" className="text-red-300">Informe de 1 a 99.999 etiquetas ou cadastre sem imprimir.</p>}
            </section>}
            <label className="flex items-center gap-3 text-sm">
              <input
                type="checkbox"
                className="size-5 accent-emerald-300 shrink-0"
                checked={ok}
                onChange={(e) => confirmar(e.target.checked)}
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
              className="w-full rounded-xl py-4 px-2 bg-emerald-300 font-semibold text-black disabled:opacity-50">
              {ocupado?"Aguarde…":(destino==="pc"?"Cadastrar e enviar":"Cadastrar e imprimir")+
                (valido?" "+etiquetas:"")+" etiqueta"+(etiquetas==="1"?"":"s")+(destino==="pc"?" ao PC":"")}
            </button>}
            <button type="submit" disabled={bloqueado}
              className="w-full rounded-xl py-4 font-semibold disabled:opacity-50 border border-zinc-600">
              {ocupado ? "Aguarde…" : "Cadastrar na "+onde}
              {!ocupado && <span> sem imprimir</span>}
            </button>
          </fieldset>
        </form>
    </div>
  );
}
