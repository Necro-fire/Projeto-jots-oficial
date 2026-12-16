import { useEffect, useRef, useState } from "react";
import { CoresDaLente } from "./CoresDaLente";
import { Camera, X, ImagePlus } from "lucide-react";
import type { DbProduct } from "@/hooks/useSupabaseData";
import { funilContinuo, sugerir, Trava } from "@/lib/leitura";
import { realcar, quadro, barras, iniciarOCR } from "@/lib/optica";

import type { Filial } from "@/contexts/FilialContext";

type Props = {
  filial?: string;
  carregando?: boolean;
  localizar?: (codigo: string) => Filial | undefined;
  trocarFilial?: (filial: Filial) => void;
  produtos: DbProduct[];
  quantidades: Map<string, number>;
  adicionar: (p: DbProduct) => void;
  desfazer: (id: string) => void;
  fechar: () => void;
  som?: AudioContext;
};
const modos = ["Auto", "Etiqueta", "Haste", "Lente"] as const;
export function Leitor(props: Props) {
  const [coresAbertas, abrirCores] = useState(false);
  const [modeloPausado, pausarModelo] = useState("");
  const fundo = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (fundo.current) fundo.current.inert = coresAbertas;
  }, [coresAbertas]);
  const [fora, setFora] = useState(false);
  const [pistas,mostrarPistas]=useState<ReturnType<ReturnType<typeof funilContinuo>>>(null);
  const [lido, registrarTexto] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const selecionando = useRef(false);
  const arquivo = useRef<HTMLInputElement>(null);
  const trava = useRef(new Trava());
  const [modo, setModo] = useState<(typeof modos)[number]>("Auto");
  const [manual, digitar] = useState("");
  const [codigoLido, setCodigo] = useState("");
  const outraFilial = codigoLido && !manual ? props.localizar?.(codigoLido) : undefined;
  const [zoom, setZoom] = useState(1.25);
  const [ativo, setAtivo] = useState(false);
  const [tentativa, repetir] = useState(0);
  const [aviso, avisar] = useState("Abrindo câmera…");
  const [itens, escolher] = useState<DbProduct[]>([]);
  const [ultimo, mostrar] = useState("");
  const [foto, setFoto] = useState("");
  const [falha, setFalha] = useState(false);
  const [pausa, pausar] = useState(false);
  const atual = useRef(props);
  atual.current = props;
  const produto = props.produtos.find((p) => p.id === ultimo);
  const qtd = props.quantidades.get(ultimo) || 0;
  const disponivel = (p: DbProduct) =>
    p.stock - (atual.current.quantidades.get(p.id) || 0);
  const ocr = useRef<ReturnType<typeof iniciarOCR>>();
  const getOCR = () => (ocr.current ??= iniciarOCR());
  function incluir(p: DbProduct) {
    const item = atual.current.produtos.find(
      (x) => x.id === p.id && x.status === "active",
    );
    if (!item || disponivel(item) <= 0) {
      avisar("Sem estoque disponível");
      return;
    }
    if (!coresAbertas) pausarModelo("");
    trava.current.registrar(p.id);
    atual.current.adicionar(item);
    mostrar(item.id);
    registrarTexto(""); mostrarPistas(null);
    escolher([]);
    avisar("Adicionado • Pode ler outra peça");
    const som = atual.current.som;
    if (som?.state === "running") {
      const osc = som.createOscillator(),
        ganho = som.createGain();
      ganho.gain.value = 0.09;
      osc.frequency.value = 1040;
      osc.connect(ganho).connect(som.destination);
      osc.start();
      osc.stop(som.currentTime + 0.11);
    }
  }
  function concluirCor(p?: DbProduct) {
    if (!coresAbertas) return;
    pausarModelo(itens[0].model || itens[0].referencia);
    abrirCores(false);
    escolher([]);
    registrarTexto(""); mostrarPistas(null);
    setFoto("");
    if (p) incluir(p);
    else avisar("Leitura cancelada. Aponte para outra peça.");
  }
  useEffect(() => {
    const el = dialog.current!;
    const input = arquivo.current;
    const cancelou = () => {
      selecionando.current = false;
    };
    input?.addEventListener("cancel", cancelou);
    el.showModal();
    const parar = () => {
      if (document.hidden && !selecionando.current) atual.current.fechar();
    };
    document.addEventListener("visibilitychange", parar);
    return () => {
      document.removeEventListener("visibilitychange", parar);
      input?.removeEventListener("cancel", cancelou);
      el.close();
      ocr.current?.then((w) => w.terminate()).catch(() => {});
      ocr.current = undefined;
    };
  }, []);
  useEffect(() => {
    if (foto) return;
    let saiu = false;
    let stream: MediaStream | undefined;
    const parar = () => stream?.getTracks().forEach((t) => t.stop());
    async function abrir() {
      setFalha(false);
      avisar("Abrindo câmera…");
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        if (saiu) {
          parar();
          return;
        }
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        if (!saiu) {
          setAtivo(true);
          avisar("Pronto para ler");
        }
      } catch {
        parar();
        if (!saiu) {
          setFalha(true);
          avisar(
            "Câmera indisponível. Permita o acesso no navegador ou escolha uma foto.",
          );
        }
      }
    }
    abrir();
    return () => {
      saiu = true;
      parar();
      setAtivo(false);
    };
  }, [tentativa, foto]);
  useEffect(
    () => () => {
      if (foto) URL.revokeObjectURL(foto);
    },
    [foto],
  );
  useEffect(() => {
    if (props.carregando || manual || pausa || fora || itens.length || (!foto && !ativo)) return;
    let saiu = false,
      ocupado = false,
      proxima = 0,
      barreira = 0,
      semOCR = false;
    let timer: number;
    let rodada = 0;
    const filtrar=funilContinuo(atual.current.produtos);
    let semReferencia = 0;
    let ultimaBarra = 0;
    const estabilidade = new Trava();
    const catalogo = (etiqueta = false) =>
      atual.current.produtos.filter((p) => p.status === "active" && (etiqueta || !p.is_acessorio));
    async function haste(c: HTMLCanvasElement, versao: number) {
      ocupado = true;
      try {
        const w = await getOCR();
        if (saiu || versao !== barreira) return;
        const tentativa = rodada++;
        // O recorte estreito pode cortar as iniciais de um modelo.
        const { data } = await w.recognize(
          realcar(c, tentativa % 2 === 0, false, true),
        );
        if (saiu || versao !== barreira) return;
        const fragmentos = [data.text];
        let leitura = sugerir(data.text, catalogo(), modo === "Lente");
        // O segundo recorte serve só para recuperar falhas. Nunca conta como
        // outro quadro e nunca substitui uma cor que já foi identificada.
        let temNumeros = /[0-9]{2}/.test(data.text);
        if (!leitura?.modelo) {
          const outro = realcar(c, false, false, true, true);
          if (outro) {
            const extra = await w.recognize(outro);
            if (saiu || versao !== barreira) return;
            temNumeros ||= /[0-9]{2}/.test(extra.data.text);
            fragmentos.push(extra.data.text);
            const opcao = sugerir(extra.data.text, catalogo(), modo === "Lente");
            if (opcao.modelo && (opcao.cor || modo !== "Haste")) leitura = opcao;
          }
        }
        // Libera outra armação do mesmo modelo após a saída da referência.
        // Perder apenas uma letra ou uma leitura não reabre a escolha.
        if (modeloPausado && !foto) {
          semReferencia = leitura?.modelo || temNumeros ? 0 : semReferencia + 1;
          if (semReferencia >= 3) {
            pausarModelo("");
            registrarTexto(""); mostrarPistas(null);
            avisar("Pronto para a próxima peça");
            return;
          }
        }
        registrarTexto(leitura?.leitura || data.text.trim().replace(/\s+/g," ").slice(0,40));
        mostrarPistas(filtrar(leitura.modelo ? [] : fragmentos, Date.now()));
        const opcoes = leitura.itens;
        if (!opcoes.length) {
            if (leitura?.modelo && leitura.cor) {
              const chave = "fora:" + leitura.modelo + "/" + leitura.cor;
              if (foto || estabilidade.confirmar(chave, Date.now())) {
                setFora(true);
                avisar("Haste lida. Essa cor não está no catálogo. Nada foi adicionado.");
              } else avisar("Conferindo a cor…");
            } else {
              avisar(tentativa < 3 ? "Centralize o código na faixa" : "Sem leitura segura. Aproxime ou digite o modelo.");
            }
            return;
        }
        const p = opcoes[0];
        const precisaCor = modo === "Lente" || !leitura.cor;
        if (precisaCor && !foto && modeloPausado && modeloPausado === leitura?.modelo) {
          avisar("Modelo já lido. Tire a peça da faixa ou toque para repetir.");
          return;
        }
        const chave = (leitura.cor || "escolher") + "/" + opcoes.map(x=>x.id).join(",");
        if (!foto && !estabilidade.confirmar(chave, Date.now())) {
          avisar("Segure a peça mais um instante");
          return;
        }
        if (!precisaCor && opcoes.length === 1 && trava.current.ultimo === p.id && !foto) {
          avisar("Peça já lida. Para repetir, toque em +1 unidade.");
          return;
        }
        if (precisaCor) {
          escolher(opcoes);
          abrirCores(true);
          return;
        }
        escolher(opcoes);
        avisar("Cor lida " + leitura.cor + ". Confira na peça antes de adicionar.");
      } catch {
        semOCR = true;
        if (!saiu && versao === barreira)
          avisar("Leitura da haste indisponível. Use a etiqueta ou a busca.");
      } finally {
        ocupado = false;
      }
    }
    async function ler(src: HTMLVideoElement | HTMLImageElement) {
      if (saiu) return;
      if (modo === "Auto" || modo === "Etiqueta") {
        try {
          let c = quadro(src, zoom, false);
          if (foto) {
            const img = src as HTMLImageElement;
            const ratio = Math.min(
              1,
              2200 / Math.max(img.naturalWidth, img.naturalHeight),
            );
            c.width = img.naturalWidth * ratio;
            c.height = img.naturalHeight * ratio;
            c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
          }
          let codigos = await barras(c);
          if (
            !codigos.length &&
            foto &&
            !saiu &&
            c.width * c.height <= 2100000
          ) {
            c.width = Math.round(c.width * 1.8);
            c.height = Math.round(c.height * 1.8);
            c.getContext("2d")!.drawImage(src, 0, 0, c.width, c.height);
            codigos = await barras(c);
          }
          if (saiu) return;
          if (codigos.length) {
            barreira++;
            ultimaBarra = Date.now();
            setCodigo(codigos.length === 1 ? codigos[0] : "");
            registrarTexto("");
            mostrarPistas(null);
            const opcoes = catalogo(true).filter((p) =>
              codigos.includes(p.barcode?.trim()),
            );
            if (codigos.length > 1) avisar("Mostre uma etiqueta por vez");
            else if (!opcoes.length) {
              avisar(atual.current.localizar?.(codigos[0])
                ? "Etiqueta de outra filial. Nada foi adicionado."
                : "Código não encontrado nesta filial. Confira a filial ou tente pela haste.");
            } else if (opcoes.length > 1 || foto) {
              escolher(opcoes);
              avisar("Confira a peça");
            } else if (
              disponivel(opcoes[0]) <= 0 &&
              trava.current.ultimo !== opcoes[0].id
            )
              avisar("Sem estoque disponível");
            else if (trava.current.ultimo !== opcoes[0].id) {
              if (trava.current.confirmar(opcoes[0].id, Date.now())) incluir(opcoes[0]);
              else avisar("Confirmando etiqueta…");
            } else avisar("Peça já lida. Confira a sacola.");
            return;
          }
          // Uma perda momentânea das barras não deve substituir o código
          // completo pelo final da numeração captado pelo leitor de texto.
          if (!foto && ultimaBarra && Date.now() - ultimaBarra < 1800) return;
          if (modo === "Auto" && !foto) setCodigo("");
          if (foto && modo === "Etiqueta")
            avisar("Código não encontrado. Escolha uma foto mais próxima.");
        } catch {
          if (!saiu) avisar("Erro ao ler a etiqueta. Tente pela haste.");
        }
      }
      if (
        !saiu &&
        modo !== "Etiqueta" &&
        !ocupado &&
        !semOCR &&
        Date.now() > proxima
      ) {
        proxima = Date.now() + 360;
        if (!ocr.current) avisar("Preparando leitor de texto…");
        void haste(quadro(src, zoom, true, true), barreira);
      }
    }
    async function ciclo() {
      const v = video.current;
      if (v && v.readyState >= 2) await ler(v);
      if (!saiu) timer = window.setTimeout(ciclo, 200);
    }
    if (foto) {
      const img = new Image();
      img.onload = () => void ler(img);
      img.onerror = () => {
        if (!saiu) avisar("Foto inválida. Tente outra imagem.");
      };
      img.src = foto;
    } else void ciclo();
    return () => {
      saiu = true;
      clearTimeout(timer);
    };
  }, [ativo, modo, zoom, pausa, fora, itens.length, foto, manual, modeloPausado, props.carregando, props.filial]);
  const btn =
    "rounded-xl min-h-11 px-4 font-semibold bg-white/10 disabled:opacity-40";
  return (
    <dialog
      ref={dialog}
      aria-label="Leitor de armações"
      onCancel={(e) => {
        if (coresAbertas) {
          e.preventDefault();
          concluirCor();
        } else props.fechar();
      }}
      className="fixed inset-0 m-0 h-[100dvh] max-h-none w-full max-w-none bg-zinc-950 text-white backdrop:bg-black overflow-y-auto"
    >
      {coresAbertas && itens.length > 0 && (
        <CoresDaLente itens={itens} disponivel={disponivel} selecionar={concluirCor} voltar={() => concluirCor()} />
      )}
      <div
        ref={fundo}
        aria-hidden={coresAbertas || undefined}
        className="mx-auto max-w-md px-4 space-y-4 text-sm"
        style={{
          paddingTop: "max(16px,env(safe-area-inset-top))",
          paddingBottom: "max(24px,env(safe-area-inset-bottom))",
        }}
      >
        <header className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold">Ler armação</h2>
            {props.filial && <div className="text-emerald-300">{props.filial}</div>}
          </div>
          <button
            className={btn}
            aria-label="Fechar leitor"
            onClick={props.fechar}
          >
            <X size={20} />
          </button>
        </header>
        <div className="flex rounded-2xl bg-white/10 p-1">
          {modos.map((m) => (
            <button
              key={m}
              aria-pressed={m === modo}
              className={
                "flex-1 rounded-xl h-11 " +
                (m === modo ? "bg-white text-black font-bold" : "")
              }
              onClick={() => {
                digitar("");
                registrarTexto(""); mostrarPistas(null);
                setFora(false);
                pausarModelo("");
                setCodigo("");
                setModo(m);
                setZoom(m === "Haste" ? 1.75 : 1.25);
                avisar("Pronto para ler");
                escolher([]);
                pausar(false);
              }}
            >
              {m}
            </button>
          ))}
        </div>
        <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-zinc-900 flex items-center justify-center">
          {foto ? (
            <img
              className={
                modo === "Etiqueta"
                  ? "object-contain w-full h-full"
                  : "object-cover w-full h-full"
              }
              style={{
                transform: modo === "Etiqueta" ? "" : "scale(" + zoom + ")",
              }}
              src={foto}
              alt="Foto da peça"
            />
          ) : (
            <video
              ref={video}
              playsInline
              muted
              autoPlay
              className="w-full h-full object-cover"
              style={{ transform: "scale(" + zoom + ")" }}
            />
          )}
          {falha && !foto ? (
            <button
              className={btn + " absolute"}
              onClick={() => repetir((t) => t + 1)}
            >
              Tentar novamente
            </button>
          ) : (
            <div
              className={
                "absolute border-2 border-emerald-300 rounded-lg w-[96%] shadow-[0_0_0_500px_#0005] " +
                (modo === "Haste" || modo === "Lente" ? "h-[16%]" : "h-[82%]")
              }
            >
              {modo === "Auto" && (
                <div className="absolute inset-x-0 top-[40%] h-[20%] border-y border-dashed border-white/80" />
              )}
            </div>
          )}
        </div>
        <div className="flex justify-between items-center gap-2">
          <span className="text-zinc-300 text-xs">
            {modo === "Etiqueta"
              ? "Mostre o código inteiro"
              : modo === "Auto"
                ? "Etiqueta na moldura ou haste na faixa"
                : modo === "Lente"
                  ? "Mostre a referência inteira, incluindo as letras"
                  : "Alinhe o texto da haste na horizontal"}
          </span>
          <button
            className={btn + " shrink-0"}
            onClick={() => {
              registrarTexto(""); mostrarPistas(null);
              setFora(false);
              setZoom((z) => (z >= 2 ? 1 : z + 0.25));
              escolher([]);
            }}
          >
            {zoom}×
          </button>
        </div>
        {modeloPausado && !itens.length && !fora && !manual && !foto && (
          <button className="w-full rounded-xl min-h-11 bg-emerald-300 font-semibold text-black" onClick={() => {
            pausarModelo("");
            avisar("Pronto para ler");
          }}>Ler {modeloPausado} de novo</button>
        )}
        {codigoLido && !manual ? (
          <div className={"rounded-xl px-3 py-2 " + (outraFilial ? "bg-red-950 text-red-100" : "bg-white/5 text-zinc-100")}>
            Código de barras · <b>{codigoLido}</b>
            {outraFilial && <>
              <p className="font-semibold">Esta etiqueta é de {outraFilial.name}.</p>
              <p className="text-sm">Trocar de loja muda a filial da venda. O estoque continua na loja de origem.</p>
              {props.trocarFilial && <button className="mt-2 w-full rounded-xl min-h-11 font-bold bg-white text-black"
                onClick={() => {
                  props.trocarFilial?.(outraFilial);
                  setCodigo(""); mostrar(""); pausarModelo("");
                  trava.current = new Trava();
                  avisar("Mostre a etiqueta de novo");
                }}>Usar PDV de {outraFilial.name}</button>}
            </>}
          </div>
        ) : modo !== "Etiqueta" && !manual && (
          <p className="break-words rounded-xl bg-white/5 px-3 py-2 text-sm text-zinc-200">
            Leitura · <b>{lido || "Aguardando referência"}</b>
          </p>
        )}
        {pistas && !manual && !fora && !itens.length && modo!=="Etiqueta" && (()=>{
          const modelos = [...new Set(pistas.itens.map(p=>p.model||p.referencia).filter(Boolean))];
          return <div className="rounded-xl bg-zinc-800 p-3 text-sm space-y-2">
            <strong>{pistas.resumo}</strong>
            <p>{modelos.length ? modelos.length+" modelo(s) compatíveis. Confira a referência antes de escolher." : "Medidas sem correspondência. Confira a haste ou digite o modelo."}</p>
            {modelos.length>0 && modelos.length<=8 && <div className="flex flex-wrap gap-2">
              {modelos.map(m=><button key={m} type="button" className="rounded-lg min-h-11 px-3 bg-white/10 font-mono" onClick={()=>{digitar(m);mostrarPistas(null);avisar("Confirme o modelo e confira a cor na haste.")}}>{m}</button>)}
            </div>}
          </div>
        })()}
        {modo !== "Etiqueta" && !itens.length && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const norm = (r: string) => (r||"").toUpperCase().replace(/[ -]/g, "");
              const opcoes = props.produtos.filter(
                (p) =>
                  p.status === "active" && !p.is_acessorio && !!norm(manual) &&
                  norm(p.model || p.referencia || "") === norm(manual),
              );
              if (!opcoes.length) {
                avisar("Modelo não encontrado. Confira a referência inteira.");
                return;
              }
              escolher(opcoes);
              abrirCores(true);
              digitar("");
              registrarTexto(""); mostrarPistas(null);
              avisar("Confira a cor na haste e toque na opção correta.");
            }}
          >
            <input
              className="min-w-0 flex-1 rounded-xl bg-white/10 px-3 text-base"
              aria-label="Referência completa"
              placeholder="Ou digite o modelo"
              autoCapitalize="characters"
              value={manual}
              onChange={(e) => {
                setFora(false);
                setCodigo("");
                digitar(e.target.value);
                avisar(
                  e.target.value
                    ? "Leitura pausada para busca manual"
                    : "Pronto para ler",
                );
              }}
            />
            <button className={btn} disabled={!manual.trim()}>
              Buscar
            </button>
          </form>
        )}
        <p role="status" className={"text-center font-medium " + (fora || outraFilial ? "text-amber-300" : "text-emerald-300")}>
          {props.carregando ? "Carregando estoque…" : aviso}
        </p>
        {coresAbertas ? null : fora ? (
          <button className={btn + " w-full"} onClick={() => {
            setFora(false);
            registrarTexto(""); mostrarPistas(null);
            setFoto("");
            avisar("Pronto para ler");
          }}>
            Continuar leitura
          </button>
        ) : itens.length > 0 ? (
          <div className="space-y-2">
            <div className="space-y-2 max-h-[30dvh] overflow-y-auto">
              {itens.map((p) => (
                <button
                  key={p.id}
                  disabled={disponivel(p) <= 0}
                  className={
                    btn + " w-full flex items-center gap-3 py-2 text-left"
                  }
                  onClick={() => {
                    incluir(p);
                    if (foto) pausar(true);
                  }}
                >
                  {p.image_url && (
                    <img
                      className="rounded-lg w-14 h-14 object-cover"
                      src={p.image_url}
                      alt=""
                    />
                  )}
                  <span className="flex-1">
                    {p.model} · {p.classificacao}
                    <br />
                    {p.lens_size ? (
                      <>
                        {p.lens_size} □ {p.bridge_size} – {p.temple_size}
                      </>
                    ) : (
                      p.color
                    )}
                    {itens.length > 1 && <small className="block">{p.referencia} · {p.barcode || p.id}</small>}
                  </span>
                  {disponivel(p) > 0
                    ? p.classificacao
                      ? <span className="rounded-lg bg-emerald-300 px-3 py-2 text-black">+ Adicionar {p.classificacao}</span>
                      : "+ Adicionar"
                    : "Sem estoque"}
                </button>
              ))}
            </div>
            <button
              className={btn + " w-full"}
              onClick={() => {
                escolher([]);
                registrarTexto(""); mostrarPistas(null);
                setFoto("");
                avisar("Pronto para ler");
              }}
            >
              Ignorar e continuar
            </button>
          </div>
        ) : (
          produto && (
            <div className="rounded-2xl bg-emerald-950 p-3 space-y-3">
              {<p className="text-xs text-emerald-200">Última peça adicionada</p>}
              <div className="flex items-center gap-3">
                {produto.image_url && (
                  <img
                    src={produto.image_url}
                    alt=""
                    className="h-16 w-16 rounded-xl object-cover"
                  />
                )}
                <div>
                  <strong>
                    {produto.model} · {produto.classificacao}
                  </strong>
                  <p>
                    {qtd} na sacola · {disponivel(produto)} disponíveis
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  className={btn + " flex-1"}
                  disabled={!qtd}
                  onClick={() => {
                    props.desfazer(ultimo);
                    avisar("Uma unidade removida");
                  }}
                >
                  Remover 1
                </button>
                <button
                  className={btn + " flex-1"}
                  disabled={disponivel(produto) <= 0}
                  onClick={() => incluir(produto)}
                >
                  +1 unidade
                </button>
              </div>
            </div>
          )
        )}
        <div className="flex gap-2">
          <input
            hidden
            ref={arquivo}
            type="file"
            accept="image/*"
            onChange={(e) => {
              selecionando.current = false;
              const f = e.target.files?.[0];
              if (f) {
                escolher([]);
                pausar(false);
                setFora(false);
                registrarTexto(""); mostrarPistas(null);
                pausarModelo("");
                setCodigo("");
                setFoto(URL.createObjectURL(f));
                avisar("Lendo foto…");
                e.target.value = "";
              }
            }}
          />
          <button
            className={btn + " flex items-center gap-2"}
            onClick={() => {
              selecionando.current = true;
              arquivo.current?.click();
            }}
          >
            <ImagePlus size={18} />
            Foto
          </button>
          {foto && (
            <button
              className={btn}
              aria-label="Voltar à câmera"
              onClick={() => {
                setFoto("");
                setFora(false);
                escolher([]);
                pausar(false);
              }}
            >
              <Camera size={18} />
            </button>
          )}
          <button
            className="flex-1 bg-white text-black font-bold rounded-xl"
            onClick={props.fechar}
          >
            Ver sacola (
            {Array.from(props.quantidades.values()).reduce((a, b) => a + b, 0)})
          </button>
        </div>
      </div>
    </dialog>
  );
}
