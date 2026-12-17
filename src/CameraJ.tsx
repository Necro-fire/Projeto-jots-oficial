import { alturaNoVisor } from "./lib/enquadramento";
import { useEffect, useRef, useState } from "react";
import "./cameraJ.css";
import { createPortal } from "react-dom";
import { X, Camera } from "lucide-react";

const vistas = ["haste", "lente", "frente", "lateral"] as const;
type Vista = (typeof vistas)[number];
const dicas = [
  "Centralize a inscrição da haste, incluindo a cor C.",
  "Opcional. Centralize só a referência impressa na lente.",
  "Ponte na cruz. Deixe os dois aros inteiros dentro da moldura azul.",
  "Deixe a armação inteira dentro da moldura azul, com a haste à direita.",
];
const botao = "rounded-full px-3 min-h-12 font-semibold bg-zinc-800 text-sm";
export function recorte(w: number, h: number, z: number) {
  const largura = Math.min(w, (h * 4) / 3) / z,
    altura = largura * 0.75;
  return [(w - largura) / 2, (h - altura) / 2, largura, altura] as const;
}
type Track = MediaStreamTrack & {
  getCapabilities: () => { focusMode?: string[] };
};
export default function CameraJ({
  inicial,
  refazerUma = false,
  avulsa,
  fechar,
  usar,
}: {
  inicial: number;
  refazerUma?: boolean;
  avulsa?: string;
  fechar: () => void;
  usar: (tipo: Vista, foto: string) => void;
}) {
  const [passo, ir] = useState(inicial),
    [foto, ver] = useState(""),
    [zoom, ampliar] = useState(1.5);
  const [erro, avisar] = useState(""),
    [pronto, ok] = useState(false),
    [trava, fixar] = useState<boolean | null>(null);
  const video = useRef<HTMLVideoElement>(null),
    sair = useRef(fechar);
  sair.current = fechar;
  useEffect(() => {
    let ativo = true,
      stream: MediaStream | undefined;
    const v = video.current!,
      old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const parar = () => stream?.getTracks().forEach((t) => t.stop());
    const fecharAoSair = () => {
      if (document.hidden) {
        parar();
        sair.current();
      }
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") sair.current();
    };
    document.addEventListener("visibilitychange", fecharAoSair);
    document.addEventListener("keydown", tecla);
    async function abrir() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 2560 },
            height: { ideal: 1920 },
          },
        });
        if (!ativo) {
          parar();
          return;
        }
        v.srcObject = stream;
        await v.play();
        const track = stream.getVideoTracks()[0] as Track;
        const modos = (track.getCapabilities?.() as { focusMode?: string[] })
          ?.focusMode;
        if (modos?.includes("manual") && modos.includes("continuous"))
          fixar(false);
      } catch {
        parar();
        if (ativo)
          avisar(
            "Não foi possível abrir a câmera. Confira a permissão no Safari ou volte e escolha as fotos da galeria.",
          );
      }
    }
    void abrir();
    return () => {
      ativo = false;
      parar();
      v.srcObject = null;
      document.body.style.overflow = old;
      document.removeEventListener("visibilitychange", fecharAoSair);
      document.removeEventListener("keydown", tecla);
    };
  }, []);
  async function foco() {
    const t = (video.current?.srcObject as MediaStream)?.getVideoTracks()[0];
    try {
      const mode = trava ? "continuous" : "manual";
      await t.applyConstraints({
        advanced: [{ focusMode: mode } as MediaTrackConstraintSet],
      });
      if ((t.getSettings() as { focusMode?: string }).focusMode !== mode)
        throw Error();
      fixar(!trava);
    } catch {
      fixar(null);
    }
  }
  function capturar() {
    const v = video.current!;
    if (!v.videoWidth || v.readyState < 2) return;
    const rect = recorte(v.videoWidth, v.videoHeight, zoom);
    const c = document.createElement("canvas");
    c.width = Math.round(rect[2]);
    c.height = Math.round(rect[3]);
    try {
      c.getContext("2d")!.drawImage(v, ...rect, 0, 0, c.width, c.height);
      const captura = c.toDataURL("image/jpeg", 0.95);
      if (!captura || captura === "data:,") throw Error();
      ver(captura);
    } catch {
      avisar("Não consegui guardar a foto. Volte à ficha e abra a câmera novamente.");
    } finally {
      c.width = c.height = 1;
    }
  }
  function aceitar() {
    usar(vistas[passo], foto);
    if (passo === 3 || refazerUma) {
      fechar();
      return;
    }
    if (trava) void foco();
    ir(passo + 1);
    ver("");
  }
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Câmera guiada"
      className="j-camera pointer-events-auto fixed inset-0 z-[150] bg-zinc-950 text-white overflow-hidden overscroll-contain"
      style={{
        paddingTop: "max(12px,env(safe-area-inset-top))",
        paddingBottom: "max(16px,env(safe-area-inset-bottom))",
      }}
    >
      <div className="j-camera-content mx-auto max-w-lg px-3">
        <div className="flex items-center justify-between">
          <span className="text-xs tracking-widest text-blue-300">
            JOTS · {avulsa || ("FOTO " + (passo + 1) + " DE 4")}
          </span>
          <button
            type="button"
            aria-label="Fechar câmera"
            className="p-3"
            onClick={fechar}
          >
            <X />
          </button>
        </div>
        <div className="flex gap-2">
          {!avulsa && vistas.map((k, j) => (
            <button
              type="button"
              key={k}
              onClick={() => {
                ir(j);
                ver("");
              }}
              disabled={!!foto || (refazerUma && j !== inicial)}
              className={
                "capitalize rounded-lg flex-1 py-3 " +
                (j === passo
                  ? "bg-white text-black font-semibold"
                  : "bg-zinc-800")
              }
            >
              {k}
            </button>
          ))}
        </div>
        <div className="j-hint flex items-center gap-2">
        {passo===1 && !foto && <button type="button" className="text-blue-300 shrink-0 text-sm py-2" onClick={()=>{ir(2);if(trava)void foco()}}>Pular lente</button>}
        <p aria-live="polite" className="text-sm">
          {avulsa ? "Centralize o item e mantenha as bordas visíveis." : foto
            ? (passo >= 2 ? "A parte clara vai para o catálogo. Confira as bordas." : "Confira a nitidez e veja se a peça está inteira.")
            : dicas[passo]}
        </p>
        </div>
        <div className="j-view">
        <div className="j-frame relative overflow-hidden aspect-[4/3] bg-black rounded-2xl">
          <video
            ref={video}
            muted
            autoPlay
            playsInline
            onPlaying={() => ok(true)}
            className="w-full h-full object-cover"
            style={{ transform: "scale(" + zoom + ")" }}
          />
          {foto && (
            <img alt="Conferir foto" src={foto} className="absolute inset-0 w-full h-full" />
          )}
          {avulsa ? null : passo >= 2 ? (
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center">
              <div
                data-janela-catalogo=""
                style={{ height: alturaNoVisor + "%" }}
                className="relative w-full shadow-[0_0_0_600px_rgba(0,0,0,.72)]"
              >
                {!foto && (
                  <div className="absolute inset-x-[5%] inset-y-[6%] rounded-xl border-2 border-blue-300">
                    {passo === 2 && (
                      <div className="absolute left-1/2 h-full border-l border-dashed border-white/90" />
                    )}
                    <div
                      style={{ top: passo === 2 ? "42%" : "50%" }}
                      className="absolute w-full border-t border-dashed border-white/90"
                    />
                  </div>
                )}
              </div>
            </div>
          ) : !foto && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="w-[90%] h-[21%] border-2 border-blue-300 rounded-xl shadow-[0_0_0_600px_rgba(0,0,0,.4)]" />
            </div>
          )}
        </div>
        </div>
        <div className="j-actions">
        {erro ? (
          <>
            <p role="alert">{erro}</p>
            <button type="button" className={botao} onClick={fechar}>
              Voltar à ficha
            </button>
          </>
        ) : foto ? (
          <div className="flex justify-center gap-3">
            <button type="button" className={botao} onClick={() => ver("")}>
              Refazer
            </button>
            <button
              type="button"
              className={botao + " !bg-blue-600 text-white"}
              onClick={aceitar}
            >
              {passo === 3 || refazerUma ? "Usar e conferir" : "Usar e avançar"}
            </button>
          </div>
        ) : (
          <>
            <div className="flex gap-1 justify-center items-center">
              {[1, 1.5, 2].map((z) => (
                <button
                  type="button"
                  key={z}
                  aria-pressed={z === zoom}
                  className={
                    botao + (z === zoom ? " !bg-blue-600 text-white" : "")
                  }
                  onClick={() => ampliar(z)}
                >
                  {z}×
                </button>
              ))}
              {trava !== null && (
                <button type="button" className={botao} onClick={foco}>
                  {trava ? "Liberar foco" : "Travar foco"}
                </button>
              )}
            </div>
            <button
              type="button"
              disabled={!pronto}
              className="mx-auto flex items-center gap-2 rounded-full py-4 px-7 text-black font-bold bg-white disabled:opacity-50"
              onClick={capturar}
            >
              <Camera />
              {pronto ? "Fotografar" : "Abrindo…"}
            </button>
          </>
        )}
        </div>
        <p className="j-note text-center text-xs text-zinc-400">
          A moldura serve de guia e não aparece na foto. Só a lateral e a frente
          vão para o catálogo.
        </p>
      </div>
    </div>,
    document.body,
  );
}
