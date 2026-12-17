import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { faixas, type Precos } from "@/lib/precosJ";
import { cadastroFiliais } from "@/lib/piloto";

// A estação consulta a sugestão somente durante o cadastro autorizado.
// O banco também aplica a regra para quem não tem acesso a custos.
export function useCustosLinha(consultar: boolean) {
  const [custos, atualizar] = useState<Partial<Precos>>();
  const ativo = cadastroFiliais && consultar;
  useEffect(() => {
    atualizar(undefined);
    if (!ativo) return;
    let aberta = true;
    async function carregar() {
      try {
        const {data,error} = await (supabase as any).rpc("jots_custos_sugeridos", {});
        if (!aberta || error || !data) return;
        const valores: Partial<Precos> = {};
        for (const linha of faixas) {
          if (Number.isFinite(data[linha]) && data[linha]>0) valores[linha] = data[linha];
        }
        atualizar(valores);
      } catch {
        // A consulta de prévia não bloqueia o cadastro nem desativa a regra do banco.
      }
    }
    void carregar();
    return () => { aberta=false; };
  }, [ativo]);
  return ativo ? custos : undefined;
}
