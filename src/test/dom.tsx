import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { ReactElement } from "react";
import { waitFor as esperar } from "./renderHook";

/**
 * Utilitários mínimos para testar telas sem @testing-library/dom (não instalado no projeto).
 * Cobrem só o que os testes usam, com os mesmos nomes da Testing Library.
 */
const montados: { root: Root; no: HTMLElement }[] = [];

export function render(ui: ReactElement) {
  const no = document.body.appendChild(document.createElement("div"));
  const root = createRoot(no);
  act(() => root.render(ui));
  montados.push({ root, no });
}

export function cleanup() {
  montados.splice(0).forEach(({ root, no }) => {
    act(() => root.unmount());
    no.remove();
  });
  document.body.innerHTML = "";
}

type Nome = string | RegExp;
const confere = (texto: string, nome: Nome) =>
  typeof nome === "string" ? texto === nome : nome.test(texto);
const textoDe = (el: Element) => (el.textContent ?? "").replace(/\s+/g, " ").trim();

/** Nome acessível simplificado: aria-labelledby, aria-label ou o próprio texto. */
function nomeDe(el: Element) {
  const porId = el.getAttribute("aria-labelledby");
  const rotulo = porId ? document.getElementById(porId) : null;
  return rotulo ? textoDe(rotulo) : el.getAttribute("aria-label") ?? textoDe(el);
}

const SELETORES: Record<string, string> = {
  button: "button",
  img: "img",
  combobox: '[role="combobox"]',
  dialog: '[role="dialog"]',
  listbox: '[role="listbox"]',
  option: '[role="option"]',
};

export function within(escopo: ParentNode) {
  const todos = (seletor: string) => Array.from(escopo.querySelectorAll<HTMLElement>(seletor));
  const porPapel = (papel: string, opcoes: { name?: Nome } = {}) =>
    todos(SELETORES[papel]).filter((el) => opcoes.name === undefined || confere(nomeDe(el), opcoes.name));
  /** Elementos com texto próprio que confere (o mais interno, não os que o contêm). */
  const porTexto = (nome: Nome) =>
    todos("*").filter(
      (el) => confere(textoDe(el), nome) && !Array.from(el.children).some((f) => confere(textoDe(f), nome)),
    );
  const porRotulo = (nome: string) =>
    todos("label")
      .filter((l) => textoDe(l) === nome)
      .map((l) => document.getElementById(l.getAttribute("for") ?? ""))
      .filter((el): el is HTMLElement => !!el);

  const primeiro = (lista: HTMLElement[], descricao: string) => {
    if (!lista[0]) throw new Error(`Não encontrado: ${descricao}`);
    return lista[0];
  };

  return {
    queryByRole: (papel: string, opcoes?: { name?: Nome }) => porPapel(papel, opcoes)[0] ?? null,
    getByRole: (papel: string, opcoes?: { name?: Nome }) =>
      primeiro(porPapel(papel, opcoes), `${papel} ${opcoes?.name ?? ""}`),
    getAllByRole: porPapel,
    findByRole: async (papel: string, opcoes?: { name?: Nome }) => {
      let achado!: HTMLElement;
      await esperar(() => { achado = primeiro(porPapel(papel, opcoes), `${papel} ${opcoes?.name ?? ""}`); });
      return achado;
    },
    queryByText: (nome: Nome) => porTexto(nome)[0] ?? null,
    getByText: (nome: Nome) => primeiro(porTexto(nome), `texto ${nome}`),
    getAllByText: porTexto,
    findByText: async (nome: Nome) => {
      let achado!: HTMLElement;
      await esperar(() => { achado = primeiro(porTexto(nome), `texto ${nome}`); });
      return achado;
    },
    getByLabelText: (nome: string) => primeiro(porRotulo(nome), `rótulo ${nome}`),
  };
}

export const screen = within(document);

/** Dispara o evento dentro do `act`; retorna false quando o padrão foi impedido. */
function disparar(alvo: Element, evento: Event) {
  let permitido = true;
  act(() => { permitido = alvo.dispatchEvent(evento); });
  return permitido;
}

export const fireEvent = {
  change(alvo: Element, { target }: { target: { value: string } }) {
    // O React só percebe a mudança se o valor for gravado pelo setter nativo.
    const prototipo = alvo instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototipo, "value")!.set!.call(alvo, target.value);
    return disparar(alvo, new Event("input", { bubbles: true }));
  },
  keyDown: (alvo: Element, init: KeyboardEventInit) =>
    disparar(alvo, new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init })),
  /** O onBlur do React escuta `focusout`. */
  blur: (alvo: Element) => disparar(alvo, new FocusEvent("focusout", { bubbles: true })),
  wheel: (alvo: Element, init: WheelEventInit = {}) =>
    disparar(alvo, new WheelEvent("wheel", { bubbles: true, cancelable: true, ...init })),
  click: (alvo: Element) => disparar(alvo, new MouseEvent("click", { bubbles: true, cancelable: true })),
  error: (alvo: Element) => disparar(alvo, new Event("error")),
};

export { act, esperar };
export async function waitFor(condicao: () => void) {
  await esperar(condicao);
}
