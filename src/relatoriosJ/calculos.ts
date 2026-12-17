import { startOfDay, subDays, addDays } from "date-fns";
import type { DateRange } from "@/components/DateRangeFilter";

export type Venda = {
  client_id?: string | null;
  client_name?: string;
  id: string;
  filial_id: string;
  status: string;
  origin: string;
  total: number;
  created_at: string;
  payment_method: string;
};
export type Item = {
  id: string;
  venda_id: string;
  produto_id: string;
  quantity: number;
  total: number;
  status: string;
};
export type Produto = {
  id: string;
  model: string;
  referencia: string;
  classificacao: string;
  category: string;
  is_acessorio: boolean;
  cor_acessorio: string;
  cor_armacao: string;
  color: string;
  estilo: string;
  lens_size: number;
  image_url: string;
  status: string;
  linha_venda?: string;
  formato_olho?: string;
};
export type Saldo = { id: string; produto_id: string; filial_id: string; quantidade: number };
export type Base = { vendas: Venda[]; itens: Item[]; produtos: Produto[]; saldos: Saldo[] };
export type Grupo = "armacoes" | "acessorios" | "outros";
export type Linha = {
  key: string;
  filial: string;
  produto: Produto;
  grupo: Grupo;
  nome: string;
  cor: string;
  saldo: number | null;
  un: number;
  valor: number;
  pedidos: number;
  un30: number;
  pedidos30: number;
};
export const real = (centavos: number) =>
  (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const percentual = (n: number, d: number) =>
  d ? ((100 * n) / d).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%" : "—";
export function janelas(range: DateRange, agora: Date) {
  const inicio = +startOfDay(range.from),
    fim = +addDays(startOfDay(range.to), 1);
  const desde = +subDays(startOfDay(agora), 29),
    ate = +agora + 1;
  const blocos =
    fim < desde
      ? [
          [inicio, fim],
          [desde, ate],
        ]
      : inicio >= ate
        ? [[desde, ate]]
        : [[Math.min(inicio, desde), Math.max(fim, ate)]];
  return { inicio, fim, desde, ate, blocos };
}
const cents = (n: number) => {
  if (!Number.isFinite(n) || n < 0) throw Error("Valor de venda inválido");
  return Math.round(n * 100);
};
// Distribui centavos residuais pelos maiores restos, sem aplicar descontos outra vez.
export function ratear(total: number, pesos: number[]) {
  const base = pesos.reduce((s, p) => s + p, 0);
  if (!base) return pesos.map(() => 0);
  const partes = pesos.map((p) => Math.floor((total * p) / base));
  const falta = total - partes.reduce((s, p) => s + p, 0);
  pesos
    .map((p, i) => ({ i, resto: (total * p) % base }))
    .sort((a, b) => b.resto - a.resto)
    .slice(0, falta)
    .forEach(({ i }) => partes[i]++);
  return partes;
}
export function grupo(p?: Produto): Grupo {
  if (!p) return "outros";
  const cat = (p.category || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
  if (p.is_acessorio || cat.startsWith("acessorio")) return "acessorios";
  return /^(receituario|solar|clip[ -]?on|armacao|oculos)/.test(cat) ? "armacoes" : "outros";
}
export function resumir(base: Base, filial: string, range: DateRange, agora: Date) {
  const { inicio, fim, desde, ate } = janelas(range, agora);
  const produtos = new Map(base.produtos.map((p) => [p.id, p]));
  const saldos = new Map(base.saldos.map((s) => [s.filial_id + "/" + s.produto_id, s.quantidade]));
  const itens = new Map<string, Item[]>();
  for (const item of base.itens) {
    if ((item.status || "active") !== "active") continue;
    if (!Number.isSafeInteger(item.quantity) || item.quantity <= 0) throw Error("Quantidade inválida");
    if (!itens.has(item.venda_id)) itens.set(item.venda_id, []);
    itens.get(item.venda_id)!.push(item);
  }
  const linhas = new Map<string, Linha>();
  const mix = {
    armacoes: { valor: 0, un: 0 },
    acessorios: { valor: 0, un: 0 },
    outros: { valor: 0, un: 0 },
  };
  const dias = new Map<number,Map<string,number>>();
  const porHora = Array.from({length:24}, () => new Map<string,number>());
  const pagamento = new Map<string, number>(),
    horas = Array<number>(24).fill(0);
  let total = 0,
    pedidos = 0,
    semItens = 0,
    semFicha = 0,
    ajustes = 0;
  for (const v of base.vendas) {
    if (
      (filial !== "all" && v.filial_id !== filial) ||
      v.status !== "concluida" ||
      v.origin === "consignado"
    )
      continue;
    const data = new Date(v.created_at),
      atual = +data >= inicio && +data < fim,
      recente = +data >= desde && +data < ate;
    if (!atual && !recente) continue;
    const valor = cents(v.total),
      lista = itens.get(v.id) || [],
      pesos = lista.map((i) => cents(i.total));
    const baseValor = pesos.reduce((s, p) => s + p, 0),
      rateio = ratear(valor, pesos);
    if (atual) {
      const dia=+startOfDay(data);
      const lojas = dias.get(dia) ?? new Map<string,number>();
      lojas.set(v.filial_id,(lojas.get(v.filial_id) ?? 0)+valor);
      dias.set(dia,lojas);
      const hora = porHora[data.getHours()];
      hora.set(v.filial_id,(hora.get(v.filial_id) ?? 0)+valor);
      total += valor;
      pedidos++;
      horas[data.getHours()] += valor;
      const meio = v.payment_method?.trim() || "Não informado";
      pagamento.set(meio, (pagamento.get(meio) || 0) + valor);
      if (!baseValor) mix.outros.valor += valor;
      else if (baseValor !== valor) ajustes++;
    }
    if (!lista.length) semItens++;
    const vistos = new Set<string>();
    lista.forEach((item, i) => {
      const p = produtos.get(item.produto_id),
        tipo = grupo(p);
      if (atual) {
        mix[tipo].valor += rateio[i];
        mix[tipo].un += item.quantity;
      }
      if (!p) {
        semFicha += item.quantity;
        return;
      }
      const key = v.filial_id + "/" + p.id;
      if (!linhas.has(key)) {
        const saldo = saldos.get(key);
        linhas.set(key, {
          key,
          filial: v.filial_id,
          produto: p,
          grupo: tipo,
          nome: [(tipo === "acessorios" ? p.model || p.referencia : p.referencia || p.model) || "Sem modelo", p.classificacao].filter(Boolean).join(" · "),
          cor:
            (tipo === "acessorios" ? p.cor_acessorio : p.cor_armacao) || p.color || "Cor não informada",
          saldo: Number.isSafeInteger(saldo) && saldo >= 0 ? saldo : null,
          un: 0,
          valor: 0,
          pedidos: 0,
          un30: 0,
          pedidos30: 0,
        });
      }
      const l = linhas.get(key)!;
      if (atual) {
        l.un += item.quantity;
        l.valor += rateio[i];
        if (!vistos.has(key)) l.pedidos++;
      }
      if (recente) {
        l.un30 += item.quantity;
        if (!vistos.has(key)) l.pedidos30++;
      }
      vistos.add(key);
    });
  }
  const todos = [...linhas.values()];
  const ranking = todos
    .filter((l) => l.un > 0)
    .sort((a, b) => b.un - a.un || b.valor - a.valor || a.nome.localeCompare(b.nome));
  return {
    total,
    pedidos,
    ticket: pedidos ? Math.round(total / pedidos) : 0,
    mix,
    horas,
    porHora,
    diario: [...dias].map(([data,filiais])=>({
      data:new Date(data), filiais, valor:[...filiais.values()].reduce((s,n)=>s+n,0),
    })),
    meios: [...pagamento].sort((a, b) => b[1] - a[1]),
    ranking,
    todos,
    semFicha,
    semItens,
    ajustes,
    semSaldo: todos.filter((l) => l.un30 && l.saldo === null).length,
    agora,
  };
}
export type Resumo = ReturnType<typeof resumir>;
export function recomprar(linhas: Linha[], dias: number) {
  return linhas
    .filter((l) => l.un30 > 0 && l.saldo !== null && l.produto.status !== "inativo")
    .map((l) => ({
      ...l,
      duracao: Math.floor((l.saldo! * 30) / l.un30),
      repor: Math.ceil((l.un30 * dias) / 30) - l.saldo!,
    }))
    .filter((l) => l.repor > 0)
    .sort(
      (a, b) =>
        Number(a.saldo !== 0) - Number(b.saldo !== 0) || a.duracao - b.duracao || b.repor - a.repor,
    );
}
export const perfis = ["Formato", "Cor", "Linha", "Tamanho do olho", "Categoria"];
export function perfil(linhas: Linha[], opcao: number) {
  const mapa = new Map<string, number>();
  for (const l of linhas.filter((l) => l.grupo === "armacoes")) {
    const p = l.produto;
    const nome =
      [
        p.formato_olho || p.estilo,
        l.cor,
        p.linha_venda,
        p.lens_size > 0 ? p.lens_size + " mm" : "",
        p.category,
      ][opcao]?.trim() || "Não informado";
    mapa.set(nome, (mapa.get(nome) || 0) + l.un);
  }
  return [...mapa].sort((a, b) => b[1] - a[1]);
}
