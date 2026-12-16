import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { FILIAIS_PILOTO, type FilialPiloto } from "./piloto";

type Criado = { id: string; filial_id: string; barcode: string };

export async function inserirProduto(dados: Json, filiais: string[], quantidade: number, etiquetasPC?: number) {
  if (filiais.length !== 1 || !FILIAIS_PILOTO.includes(filiais[0] as FilialPiloto))
    throw Error("Escolha uma única filial (1, 2 ou 3) para cadastrar por foto.");
  const { data, error } = await (supabase as any).rpc("etiquetas_matriz", {
        _acao: etiquetasPC === undefined ? "sem_fila" : "cadastrar", _dados: dados, _quantidade: quantidade, _etiquetas: etiquetasPC, _filial: filiais[0],
      });
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  if (!Array.isArray(data) || !data.length)
    throw new Error("Sem confirmação de cadastro. Confira os produtos antes de tentar de novo.");
  return data as unknown as Criado[];
}
