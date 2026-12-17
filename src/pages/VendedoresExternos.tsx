import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";

type Consultar = (mes: string) => Promise<unknown>;
declare global { interface Window { jotsGestaoExterna?: Consultar; jotsTreinoLocal?: boolean } }

export default function VendedoresExternos() {
  const { user, isAdmin } = useAuth();
  const [pronto, alterar] = useState(false);
  const id = user?.id;
  useEffect(() => {
    if (!id || !isAdmin) return;
    let ativo = true;
    const consultar: Consultar = async (mes) => {
      const { data } = await supabase.auth.getSession();
      if (!ativo || data.session?.user.id !== id) throw Error("Sessão encerrada");
      const resposta = await (supabase as any).rpc("desempenho_vendedores_externos", { mes });
      if (!ativo || resposta.error) throw Error("Acesso indisponível");
      return resposta.data;
    };
    window.jotsGestaoExterna = consultar;
    alterar(true);
    return () => {
      ativo = false;
      if (window.jotsGestaoExterna === consultar) delete window.jotsGestaoExterna;
    };
  }, [id, isAdmin]);
  if (!id || !isAdmin) return <p className="p-5">Acesso restrito à administração.</p>;
  if (!pronto) return <p className="p-5">Carregando vendas externas…</p>;
  return <iframe title="Desempenho dos vendedores externos" src="/vendedor-externo/gestao.html"
    style={{ display: "block", width: "100%", height: "100%", border: 0 }}/>;
}
