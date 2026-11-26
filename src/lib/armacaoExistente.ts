import { supabase } from "@/integrations/supabase/client";
import type { DbProduct } from "@/hooks/useSupabaseData";

/** O tipo compartilhado do produto não declara `classificacao`, que existe na tabela. */
export type ArmacaoCadastrada = DbProduct & { classificacao: string };

export interface BuscaArmacao {
  codigo: string;
  classificacao: string;
  /** Filial fixada no sistema; null busca em todas ("Todas as filiais"). */
  filialId: string | null;
}

/** Compara como o cadastro grava (sem espaços nas pontas), ignorando maiúsculas e minúsculas. */
export function normalizarChaveArmacao(valor: string | null | undefined): string {
  return (valor ?? "").trim().toLowerCase();
}

/**
 * Padrão de `ilike` que casa o texto literalmente. O PostgREST troca `*` por `%`,
 * então o asterisco vira `_`; a igualdade exata é conferida depois em `filtrarCorrespondenciaExata`.
 */
export function padraoIlike(valor: string): string {
  return valor.replace(/[\\%_]/g, "\\$&").replace(/\*/g, "_");
}

export function filtrarCorrespondenciaExata<T extends { referencia: string; classificacao: string }>(
  linhas: T[],
  codigo: string,
  classificacao: string,
): T[] {
  const ref = normalizarChaveArmacao(codigo);
  const cls = normalizarChaveArmacao(classificacao);
  return linhas.filter(
    (l) => normalizarChaveArmacao(l.referencia) === ref && normalizarChaveArmacao(l.classificacao) === cls,
  );
}

/**
 * Armações ativas com o mesmo código da peça e a mesma classificação.
 * Lança erro quando a consulta falha: falha não é o mesmo que "não encontrada".
 */
export async function buscarArmacoes({ codigo, classificacao, filialId }: BuscaArmacao): Promise<ArmacaoCadastrada[]> {
  let query = supabase
    .from("produtos")
    .select("*") // o cadastro é preenchido com o registro inteiro, como na edição
    .ilike("referencia", padraoIlike(codigo.trim()))
    .eq("is_acessorio", false)
    .neq("status", "inativo");
  if (filialId) query = query.eq("filial_id", filialId);

  const { data, error } = await query.order("filial_id");
  if (error) throw new Error(error.message);

  // A classificação é conferida aqui: a personalizada pode ter sido gravada com espaços nas pontas.
  return filtrarCorrespondenciaExata((data ?? []) as unknown as ArmacaoCadastrada[], codigo, classificacao);
}
