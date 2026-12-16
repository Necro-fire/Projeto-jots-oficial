import { afterEach, it, expect, vi } from "vitest";
import { cleanup, render, fireEvent, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { FilaEtiquetas } from "@/components/EtiquetasMatriz";

const api=vi.hoisted(()=>({rpc:vi.fn(), imprimir:vi.fn()}));
vi.mock("@/integrations/supabase/client",()=>({supabase:{rpc:api.rpc}}));
vi.mock("@/lib/etiquetaJ",()=>({imprimir:api.imprimir}));
afterEach(()=>{cleanup(); vi.clearAllMocks()});

it("não baixa nem confirma o pedido ao abrir a impressão ou cancelar",async()=>{
  const itens=[{id:5,modelo:"LH78016",cor:"C1",barcode:"100005496",quantidade:3,ocupada:false}];
  let confirmada=false;
  api.rpc.mockImplementation(async (nome,params)=>{
    if(params._acao==="confirmar") confirmada=true;
    return {data:params._acao==="listar"?(confirmada?[]:itens):1};
  });
  const client=new QueryClient();
  render(<QueryClientProvider client={client}><FilaEtiquetas/></QueryClientProvider>);
  fireEvent.click(await screen.findByText(/Fila de etiquetas/));
  const clicar=async (txt:string)=>{
    const botao=await screen.findByRole("button",{name:txt});
    await waitFor(()=>expect(botao).not.toBeDisabled());
    fireEvent.click(botao);
  };
  await clicar("Imprimir 3");
  await clicar("Manter na fila");
  expect(api.imprimir).toHaveBeenCalledWith(itens);
  expect(confirmada).toBe(false);
  await clicar("Imprimir fila (3)");
  await clicar("Confirmar impressão");
  await screen.findByText("Nenhuma etiqueta pendente.");
  expect(api.rpc.mock.calls.filter(c=>c[1]._acao!=="listar").map(c=>c[1]._acao))
    .toEqual(["reservar","liberar","reservar","confirmar"]);
  expect(api.rpc.mock.calls.every(c=>c[0]==="etiquetas_matriz")).toBe(true);
});
