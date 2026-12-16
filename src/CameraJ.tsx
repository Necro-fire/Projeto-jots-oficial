import { useEffect, useRef, useState } from "react";
import "./cameraJ.css";
import { createPortal } from "react-dom";
import { X, Camera } from "lucide-react";

const vistas = ["haste", "lente", "frente", "lateral"] as const;
type Vista = (typeof vistas)[number];
const dicas = [
  "Centralize a inscrição da haste, incluindo a cor C.",
  "Opcional. Centralize só a referência impressa na lente.",
  "Deixe a ponte no centro e os dois aros na mesma altura.",
  "Mostre a frente de lado, com a haste à direita.",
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
  fechar,
  usar,
}: {
  inicial: number;
  fechar: () => void;
  usar: (tipo: Vista, foto: string) => void;
}) {
  const [passo, ir] = useState(inicial),
    [foto, ver] = useState(""),
    [zoom, ampliar] = useState(1);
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
    c.getContext("2d")!.drawImage(v, ...rect, 0, 0, c.width, c.height);
    ver(c.toDataURL("image/jpeg", 0.95));
  }
  function aceitar() {
    usar(vistas[passo], foto);
    if (passo === 3) {
      fechar();
      return;
    }
    if (trava) void foco();
    ir(passo + 1);
    ver("");
    ampliar(1);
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
          <span className="text-xs tracking-widest text-emerald-300">
            JOTS · FOTO {passo + 1} DE 4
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
          {vistas.map((k, j) => (
            <button
              type="button"
              key={k}
              onClick={() => {
                ir(j);
                ver("");
                ampliar(1);
              }}
              disabled={!!foto}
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
        {passo===1 && !foto && <button type="button" className="text-emerald-300 shrink-0 text-sm py-2" onClick={()=>{ir(2);ampliar(1);if(trava)void foco()}}>Pular lente</button>}
        <p aria-live="polite" className="text-sm">
          {foto
            ? "Confira a nitidez e veja se a peça está inteira."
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
          {foto ? (
            <img
              alt="Conferir foto"
              src={foto}
              className="absolute inset-0 w-full h-full"
            />
          ) : (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div
                className={
                  "relative w-[90%] border-2 border-emerald-300 rounded-xl shadow-[0_0_0_600px_rgba(0,0,0,.4)] " +
                  ["h-[21%]", "h-[21%]", "h-[48%]", "h-[65%]"][passo]
                }
              >
                {passo === 2 && (
                  <div className="absolute left-1/2 h-full border-l border-dashed border-white/80" />
                )}
                {passo >= 2 && (
                  <div className="absolute top-1/2 w-full border-t border-dashed border-white/80" />
                )}
              </div>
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
              className={botao + " !bg-emerald-300 text-black"}
              onClick={aceitar}
            >
              {passo === 3 ? "Usar e conferir" : "Usar e avançar"}
            </button>
          </div>
        ) : (
          <>
            <div className="flex gap-1 justify-center items-center">
              {[1, 1.5, 2].map((z) => (
                <button
                  type="button"
                  key={z}
                  className={
                    botao + (z === zoom ? " !bg-emerald-300 text-black" : "")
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
