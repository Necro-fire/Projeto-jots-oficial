import type { Leitor, Compra, Unidade } from "./compradores";
import { supabase } from "@/integrations/supabase/client";
import type { DateRange } from "@/components/DateRangeFilter";
import { janelas, resumir, type Venda, type Item, type Produto, type Saldo } from "./calculos";

type Pagina = {
  data: unknown[] | null;
  count: number | null;
  error: { code?: string; message?: string } | null;
};
export async function paginar<T extends { id: string }>(
  ler: (inicio: number, fim: number) => PromiseLike<Pagina>,
) {
  const saida: T[] = [],
    ids = new Set<string>();
  let esperado: number;
  do {
    const { data, count, error } = await ler(saida.length, saida.length + 499);
    if (error) throw error;
    if (!data || count == null || !Number.isSafeInteger(count)) throw Error("Resposta incompleta");
    if (esperado === undefined) esperado = count;
    if (esperado !== count || (!data.length && saida.length < count))
      throw Error("Os dados mudaram durante a consulta");
    for (const row of data as T[]) {
      if (!row.id || ids.has(row.id)) throw Error("Página repetida");
      ids.add(row.id);
      saida.push(row);
    }
    if (saida.length > count) throw Error("Contagem inconsistente");
  } while (saida.length < esperado);
  return saida;
}
async function lotes<T>(ids: string[], ler: (bloco: string[]) => Promise<T[]>) {
  const blocos: string[][] = [];
  for (let i = 0; i < ids.length; i += 60) blocos.push(ids.slice(i, i + 60));
  const resultado: T[] = [];
  for (let i = 0; i < blocos.length; i += 3) {
    const parte = await Promise.all(blocos.slice(i, i + 3).map(ler));
    for (const linhas of parte) resultado.push(...linhas);
  }
  return resultado;
}
// Usa apenas a sessão já autenticada pelo sistema. Sem chave de serviço ou escrita.
export async function consultar(
  filial: string,
  range: DateRange,
  signal: AbortSignal,
  agora = new Date(),
) {
  const { blocos } = janelas(range, agora);
  const vendas: Venda[] = [],
    itens: Item[] = [];
  for (const [inicio, fim] of blocos) {
    const de = new Date(inicio).toISOString(),
      ate = new Date(fim).toISOString();
    const [vs, it] = await Promise.all([
      paginar<Venda>((a, b) => {
        let q = supabase
          .from("vendas")
          .select("id,filial_id,status,origin,total,created_at,payment_method", { count: "exact" })
          .gte("created_at", de)
          .lt("created_at", ate)
          .eq("status", "concluida")
          .neq("origin", "consignado");
        if (filial !== "all") q = q.eq("filial_id", filial);
        return q.order("id").range(a, b).abortSignal(signal);
      }),
      paginar<Item>((a, b) => {
        let q = supabase
          .from("venda_items")
          .select("id,venda_id,produto_id,quantity,total,status,vendas!inner(id)", { count: "exact" })
          .gte("vendas.created_at", de)
          .lt("vendas.created_at", ate)
          .eq("vendas.status", "concluida")
          .neq("vendas.origin", "consignado");
        if (filial !== "all") q = q.eq("vendas.filial_id", filial);
        return q.order("id").range(a, b).abortSignal(signal);
      }),
    ]);
    vendas.push(...vs);
    for (const item of it) itens.push(item);
  }
  const ids = [
    ...new Set(
      itens
        .filter((i) => (i.status || "active") === "active")
        .map((i) => i.produto_id)
        .filter(Boolean),
    ),
  ];
  const basicos =
    "id,model,referencia,classificacao,category,is_acessorio,cor_acessorio,cor_armacao,color,estilo,lens_size,image_url,status";
  // Em bases sem a etapa de cadastro por foto, os dois campos adicionais ainda não existem.
  let estendido = true;
  const [produtos, saldos] = await Promise.all([
    lotes<Produto>(ids, async (bloco) => {
      const buscar = () =>
        paginar<Produto>((a, b) =>
          supabase
            .from("produtos")
            .select(estendido ? basicos + ",linha_venda,formato_olho" : basicos, { count: "exact" })
            .in("id", bloco)
            .order("id")
            .range(a, b)
            .abortSignal(signal),
        );
      try {
        return await buscar();
      } catch (e) {
        const err = e as { code?: string; message?: string };
        if (
          !["42703", "PGRST204"].includes(err.code) ||
          !/linha_venda|formato_olho/.test(err.message || "")
        )
          throw e;
        estendido = false;
        return buscar();
      }
    }),
    lotes<Saldo>(ids, (bloco) =>
      paginar<Saldo>((a, b) => {
        let q = supabase
          .from("estoque")
          .select("id,produto_id,filial_id,quantidade", { count: "exact" })
          .in("produto_id", bloco);
        if (filial !== "all") q = q.eq("filial_id", filial);
        return q.order("id").range(a, b).abortSignal(signal);
      }),
    ),
  ]);
  return resumir({ vendas, itens, produtos, saldos }, filial, range, agora);
}

// O histórico de compradores é independente do catálogo e da janela de reposição.
export const lerCompras: Leitor = async (filial, { de, ate }, signal) => {
  const [vendas, itens] = await Promise.all([
    paginar<Compra>((a, b) => {
      let q = supabase.from("vendas")
        .select("id,filial_id,client_id,client_name,created_at,total,status,origin", { count: "exact" })
        .eq("status", "concluida").neq("origin", "consignado").lt("created_at", ate);
      if (de) q = q.gte("created_at", de);
      if (filial !== "all") q = q.eq("filial_id", filial);
      return q.order("id").range(a, b).abortSignal(signal);
    }),
    paginar<Unidade & { id: string }>((a, b) => {
      let q = supabase.from("venda_items")
        .select("id,venda_id,quantity,status,vendas!inner(id)", { count: "exact" })
        .eq("vendas.status", "concluida").neq("vendas.origin", "consignado").lt("vendas.created_at", ate);
      if (de) q = q.gte("vendas.created_at", de);
      if (filial !== "all") q = q.eq("vendas.filial_id", filial);
      return q.order("id").range(a, b).abortSignal(signal);
    }),
  ]);
  return { vendas, itens };
};
