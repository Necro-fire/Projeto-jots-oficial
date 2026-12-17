import { addDays, addMonths, format, parseISO, startOfMonth, startOfWeek } from "date-fns";

export type Periodo = "Dia" | "Semana" | "Mês" | "Histórico";
export type Ordem = "valor" | "pecas";
export type Compra = {
  id: string;
  client_id: string | null;
  client_name: string;
  filial_id: string;
  total: number;
  created_at: string;
  origin: string;
  status: string;
};
export type Unidade = { venda_id: string; status: string | null; quantity: number };
export type Dados = { vendas: Compra[]; itens: Unidade[] };
export type Janela = { de: string | null; ate: string };
export type Leitor = (filial: string, intervalo: Janela, signal: AbortSignal) => Promise<Dados>;

// As duas praças da JOTS seguem UTC-3, independentemente do fuso do aparelho.
export const diaJots = (instante: number) => new Date(instante - 3 * 3600000).toISOString().slice(0, 10);
const iso = (d: Date) => format(d, "yyyy-MM-dd");
export function mover(dia: string, periodo: Periodo, n: number) {
  const d = parseISO(dia);
  return iso(periodo === "Mês" ? addMonths(startOfMonth(d), n) : addDays(d, n * (periodo === "Semana" ? 7 : 1)));
}
export function janela(dia: string, periodo: Periodo, agora: number): Janela {
  const ate = new Date(agora + 1).toISOString();
  if (periodo === "Histórico") return { de: null, ate };
  const data = parseISO(dia);
  const inicio = periodo === "Dia" ? data : periodo === "Mês" ? startOfMonth(data) : startOfWeek(data, { weekStartsOn: 1 });
  const limite = (s: string) => new Date(s + "T00:00:00-03:00").toISOString();
  const fim = limite(mover(iso(inicio), periodo, 1));
  return { de: limite(iso(inicio)), ate: fim < ate ? fim : ate };
}

type Grupo = { valor: number; pecas: number; pedidos: number };
type Cliente = Grupo & { id: string; nome: string; ultima: number; lojas: Map<string, Grupo> };
const novo = () => ({ valor: 0, pecas: 0, pedidos: 0 });
const somar = (g: Grupo, valor: number, pecas: number) => {
  g.valor += valor;
  g.pecas += pecas;
  g.pedidos++;
};
export function classificar(base: Dados, filial: string, periodo: Janela, ordem: Ordem) {
  const clientes = new Map<string, Cliente>(), unidades = new Map<string, number>();
  const inicio = periodo.de ? Date.parse(periodo.de) : -Infinity, fim = Date.parse(periodo.ate);
  const total = novo(), semCliente = novo();
  for (const item of base.itens) {
    if ((item.status || "active") !== "active") continue;
    if (!Number.isInteger(item.quantity) || item.quantity < 0) throw Error("Quantidade inválida");
    unidades.set(item.venda_id, (unidades.get(item.venda_id) || 0) + item.quantity);
  }
  for (const v of base.vendas) {
    if (v.status !== "concluida" || v.origin === "consignado" || (filial !== "all" && v.filial_id !== filial)) continue;
    const data = Date.parse(v.created_at);
    if (data < inicio || data >= fim) continue;
    if (!Number.isFinite(data) || !Number.isFinite(v.total) || v.total < 0) throw Error("Venda inválida");
    const valor = Math.round(v.total * 100), pecas = unidades.get(v.id) || 0;
    const id = v.client_id?.trim();
    if (!id) { somar(semCliente, valor, pecas); continue; }
    somar(total, valor, pecas);
    const c: Cliente = clientes.get(id) || { ...novo(), id, nome: "", ultima: -Infinity, lojas: new Map() };
    if (data >= c.ultima) {
      c.ultima = data;
      c.nome = v.client_name?.trim() || c.nome || "Cliente sem nome";
    }
    const loja = c.lojas.get(v.filial_id) || novo();
    somar(loja, valor, pecas);
    c.lojas.set(v.filial_id, loja);
    somar(c, valor, pecas);
    clientes.set(id, c);
  }
  const comparar = (a: Cliente, b: Cliente) => b[ordem] - a[ordem] || b.valor - a.valor ||
    b.pecas - a.pecas || b.pedidos - a.pedidos || a.nome.localeCompare(b.nome, "pt-BR") || a.id.localeCompare(b.id);
  const todos = [...clientes.values()].sort(comparar);
  const top = todos.filter(c => c[ordem] > 0).slice(0, 5);
  const lideres = new Map<string, Cliente>();
  for (const c of todos) {
    for (const [loja, g] of c.lojas) {
      const local = { ...c, ...g }, anterior = lideres.get(loja);
      if (g[ordem] > 0 && (!anterior || comparar(local, anterior) < 0)) lideres.set(loja, local);
    }
  }
  return { top, total, semCliente, lideres, quantidade: todos.length };
}
