import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { RecepcaoElgin2 } from "@/components/EtiquetasMatriz";
import { inserirProduto } from "@/lib/inserirProduto";
import Instalacoes from "@/pages/Instalacoes";

const sim = vi.hoisted(()=>({rpc:vi.fn(),print:vi.fn(),auth:vi.fn()}));
vi.mock("@/integrations/supabase/client",()=>({supabase:sim}));
vi.mock("@/lib/etiquetaJ",()=>({despacharNaElgin:sim.print}));
vi.mock("@/contexts/AuthContext",()=>({useAuth:sim.auth}));
beforeEach(()=>{sim.auth.mockReturnValue({isAdmin:true})});
afterEach(()=>{cleanup();localStorage.clear();vi.resetAllMocks();vi.useRealTimers()});

it("a página de instalação entrega o pacote da filial 2 e o roteiro de troca sem ligar a fila",()=>{
  render(<Instalacoes/>);
  expect(screen.getByRole("link",{name:"Baixar instalador"})).toHaveAttribute("download","JOTS-Elgin-Filial-2-v3.zip");
  expect(screen.getByRole("link",{name:"Baixar guia em PDF"})).toHaveAttribute("download","Guia-Elgin-Teresina.pdf");
  expect(screen.getByText("Pausar")).toBeVisible();
  expect(sim.rpc).not.toHaveBeenCalled();
  expect(sim.print).not.toHaveBeenCalled();
});

it("não apresenta os downloads a funcionários quando entram pela URL",()=>{
  sim.auth.mockReturnValue({isAdmin:false});
  render(<Instalacoes/>);
  expect(screen.queryAllByRole("link")).toHaveLength(0);
  expect(screen.getByRole("alert")).toBeVisible();
});

it("três envios simultâneos da filial 2 são despachados um por vez com as quantidades certas",async()=>{
  // Simula a RPC multifilial e a resposta do navegador. Não usa contas, banco ou hardware da loja.
  vi.useFakeTimers();
  const fila:{id:number;modelo:string;cor:string;quantidade:number;barcode:string}[]=[];
  let pendente="", ativos=0, maximo=0;
  const confirmados:number[]=[];
  sim.rpc.mockImplementation(async(nome,p)=>{
    if(p._filial!=="2")throw Error("Destino incorreto");
    if(p._acao==="listar")return {data:[...fila]};
    if(p._acao==="cadastrar"){
      const id=Number(p._dados.model.slice(-1));
      await new Promise(r=>setTimeout(r,[0,90,30,60][id]));
      const barcode="10000000"+id;
      fila.push({id,barcode,modelo:p._dados.model,cor:p._dados.classificacao,quantidade:p._etiquetas});
      return {data:[{pedido:id,barcode,filial_id:"2"}]};
    }
    if(nome==="proxima_etiqueta_matriz"){
      if(pendente)throw Error("Pedido anterior em andamento");
      if(!fila.length)return {data:[]};
      pendente=p._reserva;
      return {data:[fila[0]]};
    }
    if(p._acao==="confirmar"&&pendente===p._reserva&&p._ids[0]===fila[0].id){
      confirmados.push(fila.shift()!.id);
      pendente="";
      return {data:1};
    }
    throw Error("Operação inesperada");
  });
  sim.print.mockImplementation(async()=>{
    maximo=Math.max(maximo,++ativos);
    await new Promise(r=>setTimeout(r,80));
    --ativos;
  });
  render(<RecepcaoElgin2 conta="teste"/>);
  await act(async()=>fireEvent.click(screen.getByText("Ativar e lembrar neste PC")));
  const trio=Promise.all([1,2,3].map(i=>inserirProduto({model:"TESTE"+i,classificacao:"C"+i,filial_id:"2"},["2"],i,i)));
  await act(async()=>{await vi.advanceTimersByTimeAsync(4500)});
  expect((await trio).map(([p])=>p.pedido)).toEqual([1,2,3]);
  expect(confirmados).toEqual([2,3,1]);
  expect(maximo).toBe(1);
  expect(sim.print.mock.calls.map(([[p]])=>[p.modelo,p.cor,p.quantidade,p.barcode])).toEqual(
    [2,3,1].map(i=>["TESTE"+i,"C"+i,i,"10000000"+i]));
  expect(fila).toHaveLength(0);
});
