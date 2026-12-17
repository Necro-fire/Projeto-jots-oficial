import { supabase } from "@/integrations/supabase/client";
import { dicasValidas, type Aprendizado, type Vetores } from "./iaJots";

export async function consultarIA(filial: string, vetores: Vetores, sinal: AbortSignal, daEquipe=false) {
  const req=(supabase as any).rpc(daEquipe?"jots_ia_cadastro_filial":"jots_ia_foto",{_filial:filial,_vetores:vetores});
  const {data,error}=await (typeof req.abortSignal==="function" ? req.abortSignal(sinal) : req);
  if (error) throw Error("IA indisponível");
  return dicasValidas(data);
}

// Esta chamada acontece após a confirmação do cadastro e nunca repete o envio à Elgin.
export async function ensinarIA(filial:string, produto:string, exemplo:Aprendizado, daEquipe=false) {
  const {data,error}=await (supabase as any).rpc(daEquipe?"jots_ia_cadastro_filial":"jots_ia_foto",{
    _filial:filial, _produto:produto, _vetores:exemplo.vetores, _campos:exemplo.campos
  });
  if (error || typeof data?.gravados!=="number") throw Error("Exemplo não confirmado");
}

export function consultarIAEquipe(filial: string, vetores: Vetores, sinal: AbortSignal) {
  return consultarIA(filial,vetores,sinal,true);
}
