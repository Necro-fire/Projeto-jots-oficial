import { useEffect, useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { DbProduct } from "./useSupabaseData";
import { TAMANHO_LOTE } from "./useProgressiveList";

// Somente a lista de Produtos usa o índice. Edição e etiquetas sempre recebem fichas completas.
const completa = (p:DbProduct) => Object.prototype.hasOwnProperty.call(p, "image_url");

async function lerLote(itens:DbProduct[], campos:string, signal?:AbortSignal) {
  if (!itens.length || itens.length>TAMANHO_LOTE) throw Error("Lote inválido");
  const query = supabase.from("produtos").select(campos).in("id", itens.map(p => p.id));
  const { data, error } = await (signal ? query.abortSignal(signal) : query);
  if (error) throw error;
  const linhas = new Map((data as unknown as DbProduct[]).map(p=>[p.id,p]));
  return itens.map(p=>{
    const atual=linhas.get(p.id);
    if (!atual || atual.filial_id!==p.filial_id || atual.status==="inativo")
      throw Error("A lista mudou. Atualize os produtos.");
    return atual;
  });
}

export function useFichasVisiveis(lista:DbProduct[]) {
  // Cada alteração em tempo real troca o objeto do índice, invalidando apenas a ficha alterada.
  const cache=useRef(new WeakMap<DbProduct,DbProduct>());
  const [,redesenhar]=useState(0);
  const [falha,erro]=useState(false);
  const [tentativa,tentar]=useState(0);
  const buscar=(p:DbProduct)=>completa(p)?p:cache.current.get(p);
  const fichas=lista.map(buscar).filter((p):p is DbProduct=>!!p);
  useEffect(()=>{
    const ctrl=new AbortController();
    erro(false);
    const faltam=lista.filter(p=>!buscar(p));
    async function carregar(){
      for(let i=0;i<faltam.length;i+=TAMANHO_LOTE){
        const lote=faltam.slice(i,i+TAMANHO_LOTE);
        const dados=await lerLote(lote,"*",ctrl.signal);
        if(ctrl.signal.aborted)return;
        lote.forEach((p,j)=>cache.current.set(p,dados[j]));
        redesenhar(n=>n+1);
      }
    }
    void carregar().catch(()=>{if(!ctrl.signal.aborted)erro(true)});
    return ()=>ctrl.abort();
  },[lista,tentativa]);

  async function fotos(produtos:DbProduct[]) {
    const urls:string[]=[];
    for(let i=0;i<produtos.length;i+=TAMANHO_LOTE) {
      const lote=produtos.slice(i,i+TAMANHO_LOTE);
      const faltam=lote.filter(p=>!buscar(p));
      const lidos=faltam.length ? await lerLote(faltam,"id,status,filial_id,image_url") : [];
      const mapa=new Map(lidos.map(p=>[p.id,p.image_url]));
      for(const p of lote) {
        const url=buscar(p)?.image_url || mapa.get(p.id);
        if(url) urls.push(url);
      }
    }
    return urls;
  }
  return { fichas, fotos, falha, repetir:()=>tentar(t=>t+1), pendente:fichas.length<lista.length };
}
