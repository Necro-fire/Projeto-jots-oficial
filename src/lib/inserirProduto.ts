import { supabase } from "@/integrations/supabase/client";
import { filaNova, filialRpc, FILIAIS_PILOTO, type FilialPiloto } from "./piloto";
import type { Json } from "@/integrations/supabase/types";

type Criado = { id: string; filial_id: string; barcode: string; pedido?: number | null };

export async function inserirProduto(dados: Json, filiais: string[], quantidade: number, etiquetasPC?: number, equipe=false, cadastroFilial=false) {
  if (filiais.length !== 1 || !FILIAIS_PILOTO.includes(filiais[0] as FilialPiloto) || (equipe && filiais[0] !== "1"))
    throw Error("Confira a filial. A equipe de cadastro atende apenas a matriz.");
  if(cadastroFilial && (!filaNova(filiais[0]) || equipe)) throw Error("Cadastro indisponível nesta filial.");
  const { data, error } = cadastroFilial ? await (supabase as any).rpc("jots_foto_filial", {
    _dados:dados,_filial:filiais[0],_quantidade:quantidade,_etiquetas:etiquetasPC??null,
  }) : await (supabase as any).rpc(equipe?"jots_foto_v8":"etiquetas_matriz", {
        _acao: etiquetasPC === undefined ? "sem_fila" : "cadastrar", _dados: dados, _quantidade: quantidade, _etiquetas: etiquetasPC, ...(equipe?{}:filialRpc(filiais[0])),
      });
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  if (!Array.isArray(data) || !data.length)
    throw new Error("Sem confirmação de cadastro. Confira os produtos antes de tentar de novo.");
  return data as unknown as Criado[];
}
