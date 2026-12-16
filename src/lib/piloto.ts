export const FILIAIS_PILOTO = ["1", "2", "3"] as const;
export type FilialPiloto = (typeof FILIAIS_PILOTO)[number];

export function nomeFilialPiloto(filial: string) {
  return filial === "1" ? "Filial 1 · Matriz" : "Filial " + filial;
}

export function habilitarPiloto(chave:string|undefined,admin:boolean,uid:string|undefined,perfil:string|undefined,indisponivel:boolean){
  return chave==="matriz-adm" && !!admin && !!uid && perfil===uid && !indisponivel;
}
