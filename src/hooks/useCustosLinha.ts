import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { faixas, type Precos } from "@/lib/precosJ";

// A estação consulta a sugestão somente durante o cadastro autorizado.
// O banco também aplica a regra para quem não tem acesso a custos.
export function useCustosLinha(consultar: boolean) {
  const [custos, atualizar] = useState<Partial<Precos>>();
  // O custo é independente da fila de impressão e da liberação de outras filiais.
  useEffect(() => {
    atualizar(undefined);
    if (!consultar) return;
    let aberta = true;
    async function carregar() {
      try {
        const {data,error} = await (supabase as any).rpc("jots_custos_sugeridos", {});
        if (!aberta) return;
        if (error || !data) { atualizar({}); return; }
        const valores: Partial<Precos> = {};
        for (const linha of faixas) {
          const valor = Number(data[linha]);
          if (Number.isFinite(valor) && valor > 0) valores[linha] = valor;
        }
        atualizar(valores);
      } catch {
        if (aberta) atualizar({});
      }
    }
    void carregar();
    return () => { aberta=false; };
  }, [consultar]);
  return consultar ? custos : undefined;
}
