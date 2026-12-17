import type { Worker as Leitor } from "tesseract.js";
import { iniciarOCR } from "./optica";

// Uma instância para a sequência de cadastros desta aba. O PDV tem seu próprio leitor.
type Sessao = {
  pronto: Promise<Leitor>;
  emUso: boolean;
  relogio?: number;
};
let atual: Sessao | undefined;

function encerrar(sessao: Sessao) {
  if (atual !== sessao) return;
  atual = undefined;
  clearTimeout(sessao.relogio);
  window.removeEventListener("pagehide", sair);
  void sessao.pronto.then(leitor => leitor.terminate()).catch(() => {});
}

function sair() {
  if (atual) encerrar(atual);
}

function repouso(sessao: Sessao) {
  if (atual !== sessao) return;
  sessao.emUso = false;
  clearTimeout(sessao.relogio);
  sessao.relogio = window.setTimeout(() => encerrar(sessao), 120_000);
}

function obter(): Sessao {
  if (atual) return atual;
  const sessao: Sessao = { pronto: iniciarOCR("cadastro"), emUso: false };
  atual = sessao;
  window.addEventListener("pagehide", sair);
  // Se a rede estiver lenta, a próxima foto pode aproveitar a mesma inicialização.
  // Uma falha não pode ficar gravada na sessão nem desativar as próximas leituras.
  sessao.relogio = window.setTimeout(() => encerrar(sessao), 25_000);
  void sessao.pronto.then(() => repouso(sessao), () => encerrar(sessao));
  return sessao;
}

export function prepararLeitor() {
  if (typeof Worker !== "undefined") obter();
}

export async function usarLeitor(
  signal: AbortSignal | undefined,
  ler: (leitor: Leitor) => Promise<string>,
): Promise<string> {
  if (signal?.aborted) return "";
  const sessao = obter();
  const leitor = await sessao.pronto;
  if (signal?.aborted || atual !== sessao) return "";
  // A fila da ficha já serializa haste, lente e releituras.
  if (sessao.emUso) throw new Error("Aguarde a leitura em curso.");
  sessao.emUso = true;
  clearTimeout(sessao.relogio);
  const interromper = () => encerrar(sessao);
  signal?.addEventListener("abort", interromper, {once:true});
  try {
    return await ler(leitor);
  } catch (erro) {
    encerrar(sessao);
    throw erro;
  } finally {
    signal?.removeEventListener("abort", interromper);
    repouso(sessao);
  }
}
