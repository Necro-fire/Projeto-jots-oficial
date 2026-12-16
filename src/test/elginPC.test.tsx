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
it("só recebe novos pedidos, conserva repetidos em ordem e não reenvia uma listagem antiga",async()=>{
  const {lista}=await abrir();
  await tick();
  expect(api.send).not.toHaveBeenCalled();
  lista.push({...ref,id:2},{...ref,id:3,quantidade:1});
  api.rpc.mockClear();
  await act(async()=>{await vi.advanceTimersByTimeAsync(1010)});
  expect(api.send.mock.calls.map(c=>c[0])).toEqual([[lista[1]],[lista[2]]]);
  const ops=api.rpc.mock.calls.slice(0,4).map(c=>c[1]);
  expect(api.rpc.mock.calls.map(([nome,p])=>p._acao??nome)).toEqual([
    "proxima_etiqueta_matriz","confirmar","proxima_etiqueta_matriz","confirmar","proxima_etiqueta_matriz"
  ]);
  expect(ops[0]._ignorar).toEqual([1]);
  expect(ops[2]._ignorar).toEqual([1]);
  expect(ops[0]._reserva).toEqual(ops[1]._reserva);
  expect(ops[2]._reserva).not.toEqual(ops[1]._reserva);
  fireEvent.click(screen.getByText("Pausar"));
  lista.push({...ref,id:4});await tick();
  expect(api.send).toHaveBeenCalledTimes(2);
});
it("erro no Chrome pausa sem confirmar nem mandar duas vezes",async()=>{
  const {lista,ligar}=await abrir();
  api.send.mockRejectedValueOnce(Error("Falha"));
  lista.push({...ref,id:2});
  await tick();
  expect(screen.getByText(/Envio incerto/)).toBeTruthy();
  expect(api.rpc.mock.calls.some(c=>c[1]._acao==="confirmar")).toBe(false);
  await ligar();await tick();
  expect(api.send).toHaveBeenCalledTimes(1);
});
it("se outra estação reservou a peça, não imprime",async()=>{
  const {lista}=await abrir();
  lista.push({...ref,id:2,ocupada:true});
  await tick();
  expect(api.send).not.toHaveBeenCalled();
  expect(screen.getByText(/Recepção pausada/)).toBeTruthy();
});
it("libera a reserva sem imprimir se sair da página durante a reserva",async()=>{
  const {lista,view}=await abrir();
  lista.push({...ref,id:2});
  let done:(r:unknown)=>void;
  api.rpc.mockImplementationOnce(()=>new Promise(resolve=>{done=resolve}));
  await tick();
  view.unmount();
  await act(async()=>{done({data:[lista[1]]})});
  expect(api.rpc.mock.calls[api.rpc.mock.calls.length-1]?.[1]._acao).toBe("liberar");
  expect(api.send).not.toHaveBeenCalled();
});
it("aviso privado acorda o PC antes do intervalo e não aceita dados do aviso",async()=>{
  let aviso:()=>void;
  const canal={on:vi.fn((_tipo,_f,cb)=>{aviso=cb;return canal}),subscribe:vi.fn()};
  api.channel.mockReturnValue(canal);
  const {lista,view}=await abrir();
  expect(api.channel).toHaveBeenCalledWith("jots-fila-1",{config:{private:true}});
  lista.push({...ref,id:10});
  api.rpc.mockClear();
  await act(async()=>{aviso();aviso();await vi.advanceTimersByTimeAsync(20)});
  expect(api.rpc.mock.calls[0][0]).toBe("proxima_etiqueta_matriz");
  expect(api.rpc.mock.calls[1][1]._acao).toBe("confirmar");
  expect(api.send).toHaveBeenCalledTimes(1);
  expect(api.send).toHaveBeenCalledWith([lista[1]]);
  view.unmount();
  expect(api.removeChannel).toHaveBeenCalledWith(canal);
});
it("sem aviso, verifica a fila em um segundo",async()=>{
  const {lista}=await abrir();
  lista.push({...ref,id:12});
  await act(async()=>{await vi.advanceTimersByTimeAsync(1010)});
  expect(api.send).toHaveBeenCalledTimes(1);
});

it("uma resposta repetida não volta ao Chrome e pausa a estação",async()=>{
  await abrir();
  const repetido={data:[{...ref,id:9}]};
  api.rpc.mockResolvedValueOnce(repetido).mockResolvedValueOnce({data:1}).mockResolvedValueOnce(repetido);
  await tick();
  expect(api.send).toHaveBeenCalledTimes(1);
  expect(screen.getByText(/Recepção pausada/)).toBeTruthy();
});
it("aviso durante a impressão aguarda a confirmação e busca o próximo imediatamente",async()=>{
  let aviso:()=>void;
  const canal={on:vi.fn((_tipo,_f,cb)=>{aviso=cb;return canal}),subscribe:vi.fn()};
  api.channel.mockReturnValue(canal);
  const {lista}=await abrir();
  let acabar:()=>void;
  api.send.mockImplementationOnce(()=>new Promise<void>(resolve=>{acabar=resolve}));
  lista.push({...ref,id:2});
  await tick();
  lista.push({...ref,id:3});
  await act(async()=>{aviso();await vi.advanceTimersByTimeAsync(1100)});
  expect(api.send).toHaveBeenCalledTimes(1);
  await act(async()=>{acabar();await vi.advanceTimersByTimeAsync(10)});
  expect(api.send.mock.calls.map(c=>c[0])).toEqual([[lista[1]],[lista[2]]]);
});
