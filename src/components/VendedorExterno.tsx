import { useEffect, useState, useRef } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

interface Acesso {
  id: string;
  nome: string;
  enviar(lote: Json[], desde: number): Promise<Json>;
  sair(): Promise<void>;
}
declare global {interface Window {jotsExterno?: Acesso}}

// Somente o piloto autenticado. Nenhum token ou CPF vai para o URL ou para o módulo.
export default function VendedorExterno() {
  const { user, profile, signOut, refreshPermissions } = useAuth();
  const id=user?.id;
  const actions=useRef({signOut,refreshPermissions});
  actions.current={signOut,refreshPermissions};
  const [status, setStatus]=useState<"abrindo"|"aberto"|"bloqueado">("abrindo");
  useEffect(()=>{
    if(!id)return;
    let ativo=true;
    const acesso:Acesso={
      id, nome:profile?.nome||'Vendedor externo', sair:()=>actions.current.signOut(),
      async enviar(lote,desde){
        const {data:auth}=await supabase.auth.getSession();
        if(!ativo || auth.session?.user.id!==id)throw Error("Entre de novo.");
        const {data,error}=await (supabase as any).rpc("vendedor_externo_piloto",{lote,desde});
        if(!ativo)throw Error("Sessão encerrada.");
        if(error){
          if(error.code==="42501"){
            delete window.jotsExterno;
            setStatus("bloqueado");void actions.current.refreshPermissions();
          }
          throw error;
        }
        return data;
      }
    };
    acesso.enviar([],Number.MAX_SAFE_INTEGER).then(()=>{
      if(ativo){window.jotsExterno=acesso;setStatus("aberto");}
    }).catch(()=>{if(ativo)setStatus("bloqueado")});
    return ()=>{ativo=false;if(window.jotsExterno===acesso)delete window.jotsExterno};
  },[id,profile?.nome]);
  if(status==="bloqueado")return <main className="p-5">
    Não foi possível abrir as vendas externas. Confira a conexão e a permissão.
    <button className="p-3 underline" onClick={()=>location.reload()}>Tentar de novo</button>
    <button className="p-3 underline" onClick={()=>void signOut()}>Sair</button>
  </main>;
  if(status!=="aberto")return <p>Abrindo vendas externas…</p>;
  return <iframe title="Vendedor externo" src="/vendedor-externo/index.html"
    allow="camera; geolocation; clipboard-write" style={{border:0,display:"block",height:"100dvh",width:"100%"}}/>;
}
