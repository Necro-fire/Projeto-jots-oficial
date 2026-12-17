import { it, expect, vi } from "vitest";
import { act, renderHook } from "@/test/renderHook";
import { useFichasVisiveis } from "./useFichasVisiveis";
import type { DbProduct } from "./useSupabaseData";

const consultar=vi.hoisted(()=>vi.fn());
vi.mock("@/integrations/supabase/client",()=>({
  supabase:{from:()=>({select:(campos:string)=>({in:(_:string,ids:string[])=>{
    const resposta=consultar(campos,ids);
    return {...resposta,abortSignal:()=>Promise.resolve(resposta)};
  }})})}
}));
const indice=Array.from({length:60},(_,i)=>({id:String(i),filial_id:"1",status:"active"} as DbProduct));
const responder=(_:string,ids:string[])=>({data:ids.map(id=>({...indice[Number(id)],image_url:"foto"+id})).reverse()});

it("mantém a ordem do índice, reutiliza os lotes e busca só as fotos restantes no PDF",async()=>{
  consultar.mockImplementation(responder);
  const {result,rerender,unmount}=renderHook((lista:DbProduct[])=>useFichasVisiveis(lista),{initialProps:indice.slice(0,12)});
  await act(async()=>{});
  expect(result.current.fichas.map(f=>f.id)).toEqual(indice.slice(0,12).map(p=>p.id));
  rerender(indice.slice(0,24));
  await act(async()=>{});
  expect(consultar.mock.calls.map(c=>c[1].length)).toEqual([12,12]);
  expect(await result.current.fotos(indice)).toEqual(indice.map(p=>"foto"+p.id));
  expect(consultar.mock.calls.map(c=>c[1].length)).toEqual([12,12,12,12,12]);
  expect(consultar.mock.calls[4][0]).toBe("id,status,filial_id,image_url");
  unmount();
});

it("impede exibir a ficha de outra filial e permite tentar novamente",async()=>{
  consultar.mockImplementationOnce(()=>({data:[{...indice[0],filial_id:"2",image_url:"outra"}]})).mockImplementation(responder);
  const {result,unmount}=renderHook((lista:DbProduct[])=>useFichasVisiveis(lista),{initialProps:indice.slice(0,1)});
  await act(async()=>{});
  expect(result.current.falha).toBe(true);
  expect(result.current.fichas).toEqual([]);
  await act(async()=>{result.current.repetir()});
  expect(result.current.fichas[0].image_url).toBe("foto0");
  unmount();
});
