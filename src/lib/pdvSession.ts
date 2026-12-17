/**
 * Sacola do PDV que sobrevive à navegação: o operador pode abrir outras telas
 * (clientes, produtos, caixa...) e voltar sem perder a seleção.
 * Guarda só ids (nunca preços): ao restaurar, os produtos são relidos do banco.
 */
export interface PdvSnapshot {
  filial: string;
  productIds: string[];      // um id por unidade na sacola
  selectedClient: string;
  paymentMethod: string;
  consignacaoMode: boolean;
  /** Por id de produto: quantas unidades saem personalizadas nesta venda. */
  personalizados?: Record<string, number>;
}

function lerPersonalizados(valor: unknown): Record<string, number> | undefined {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return undefined;
  const validos = Object.entries(valor).filter(
    (par): par is [string, number] => Number.isInteger(par[1]) && (par[1] as number) > 0,
  );
  return validos.length > 0 ? Object.fromEntries(validos) : undefined;
}

const KEY = import.meta.env.DEV && !import.meta.env.VITE_SUPABASE_URL && !import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  ? "jots:teste-local:pdv" : "jots:pdv-session:v1";

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

export function loadPdvSession(): PdvSnapshot | null {
  const st = storage();
  if (!st) return null;
  try {
    const raw = st.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<PdvSnapshot>;
    if (!data || !Array.isArray(data.productIds)) return null;
    const personalizados = lerPersonalizados(data.personalizados);
    return {
      filial: String(data.filial ?? ""),
      productIds: data.productIds.filter((id): id is string => typeof id === "string"),
      selectedClient: String(data.selectedClient ?? ""),
      paymentMethod: String(data.paymentMethod ?? ""),
      consignacaoMode: Boolean(data.consignacaoMode),
      ...(personalizados ? { personalizados } : {}),
    };
  } catch {
    return null;
  }
}

/** Grava a sacola; sacola vazia e sem cliente limpa o armazenamento. */
export function savePdvSession(snap: PdvSnapshot): void {
  const st = storage();
  if (!st) return;
  try {
    if (snap.productIds.length === 0 && !snap.selectedClient) {
      st.removeItem(KEY);
    } else {
      st.setItem(KEY, JSON.stringify(snap));
    }
  } catch {
    // armazenamento cheio/bloqueado: a sacola segue funcionando só em memória
  }
}

export function clearPdvSession(): void {
  const st = storage();
  try {
    st?.removeItem(KEY);
  } catch {
    // ignora
  }
}
