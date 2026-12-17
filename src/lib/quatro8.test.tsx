import { afterEach, it, expect, vi } from "vitest";
import { cleanup, render, fireEvent, screen, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { FilaEtiquetas } from "@/components/EtiquetasMatriz";

const api=vi.hoisted(()=>({rpc:vi.fn(), send:vi.fn(), channel:vi.fn(), removeChannel:vi.fn()}));
vi.mock("@/integrations/supabase/client",()=>({supabase:api}));
vi.mock("@/lib/etiquetaJ",()=>({despacharNaElgin:api.send}));
afterEach(()=>{cleanup();vi.resetAllMocks();vi.useRealTimers()});
const ref={modelo:"3003",cor:"C7",barcode:"100000003",quantidade:2,ocupada:false};
const tick=async()=>act(async()=>{await vi.advanceTimersByTimeAsync(3100)});
async function abrir(){
  vi.useFakeTimers();
  let lista=[{...ref,id:1}];
  const confirmados=new Set<number>();
  api.rpc.mockImplementation(async(nome,p)=>{
    const abertos=lista.filter(item=>!confirmados.has(item.id));
    if(nome==="proxima_etiqueta_matriz"){
      const item=abertos.find(item=>!p._ignorar.includes(item.id));
      if(item?.ocupada)return {error:{code:"55P03"}};
      return {data:item?[item]:[]};
    }
    if(p._acao==="listar")return {data:abertos};
    if(p._acao==="confirmar")confirmados.add(p._ids[0]);
    return {data:1};
  });
  const view=render(<QueryClientProvider client={new QueryClient()}><FilaEtiquetas estacao/></QueryClientProvider>);
  await act(async()=>{await vi.advanceTimersByTimeAsync(30)});
  async function ligar(){
    await act(async()=>{fireEvent.click(screen.getByText("Receber do celular"))});
    expect(screen.getByText("Aguardando o celular")).toBeTruthy();
  }
  await ligar();
  return {lista,view,ligar};
}
it("quatro pedidos próximos e alertas sobrepostos não misturam os lotes",async()=>{
 const {lista}=await abrir();
 let n=0,pico=0;
 api.send.mockImplementation(async()=>{
   n++;pico=Math.max(n,pico);
   await new Promise(done=>setTimeout(done,110));
   n--;
 });
 for(let i=1;i<=4;i++){
   lista.push({...ref,id:1+i,modelo:"M"+i,barcode:"10000000"+i,quantidade:i});
   window.dispatchEvent(new Event("focus"));
   await act(async()=>{await vi.advanceTimersByTimeAsync(15)});
 }
 await tick();
 expect(pico).toBe(1);
 expect(api.send.mock.calls.map(c=>c[0])).toEqual(lista.slice(1).map(v=>[v]));
 expect(api.rpc.mock.calls.filter(([,p])=>p._acao==="confirmar").map(([,p])=>p._ids)).toEqual([[2],[3],[4],[5]]);
});
