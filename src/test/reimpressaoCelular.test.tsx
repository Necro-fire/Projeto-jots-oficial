import { afterEach, it, expect, vi } from "vitest";
import { cleanup, render, fireEvent, screen, act } from "@testing-library/react";
import { ReimprimirEtiqueta } from "@/components/EtiquetasMatriz";
const api=vi.hoisted(()=>({rpc:vi.fn(),local:vi.fn()}));
vi.mock("@/integrations/supabase/client",()=>({supabase:{rpc:api.rpc}}));
vi.mock("@/lib/etiquetaJ",()=>({imprimir:api.local,svgEtiqueta:()=>"<svg/>"}));
afterEach(()=>{cleanup();vi.resetAllMocks()});
const item={modelo:"BR7760",cor:"C4",barcode:"100000004",quantidade:1};
function abrir(produtoMatriz?:string){
  render(<ReimprimirEtiqueta item={item} fechar={vi.fn()} produtoMatriz={produtoMatriz}/>);
}
it("BR7760 C4 vai à fila da Elgin uma vez mesmo com cliques repetidos",async()=>{
  let concluir:(r:unknown)=>void;
  api.rpc.mockImplementationOnce(()=>new Promise(res=>{concluir=res}));
  abrir("produto-teste");
  const botao=screen.getByText("Enviar à Elgin do PC");
  const campo=screen.getByLabelText("Etiquetas");
  fireEvent.change(campo,{target:{value:"0"}});
  expect(botao).toBeDisabled();
  fireEvent.change(campo,{target:{value:"2"}});
  fireEvent.click(botao);
  fireEvent.click(botao);
  expect(api.rpc).toHaveBeenCalledTimes(1);
  expect(api.rpc).toHaveBeenCalledWith("reimprimir_etiqueta_matriz",{
    _produto:"produto-teste",_etiquetas:2,_chave:expect.any(String),_codigo:"100000004"});
  expect(api.local).not.toHaveBeenCalled();
  await act(async()=>{concluir({data:88})});
  expect(screen.getByText(/Pedido #88/)).toBeTruthy();
  expect(screen.queryByText("Enviar à Elgin do PC")).toBeNull();
});
it("preserva a chave do pedido quando falta confirmação da rede",async()=>{
  api.rpc.mockRejectedValueOnce(Error("falha de rede")).mockResolvedValueOnce({data:91});
  abrir("p");
  fireEvent.click(screen.getByText("Enviar à Elgin do PC"));
  fireEvent.click(await screen.findByText("Tentar o mesmo pedido"));
  await screen.findByText(/Pedido #91/);
  expect(api.rpc.mock.calls[0][1]._chave).toBe(api.rpc.mock.calls[1][1]._chave);
});
it("o PC e as fichas fora da matriz mantêm a impressão local",()=>{
  abrir();
  expect(screen.queryByText("Enviar à Elgin do PC")).toBeNull();
  fireEvent.click(screen.getByText("Imprimir"));
  expect(api.local).toHaveBeenCalledWith([item]);
  expect(api.rpc).not.toHaveBeenCalled();
});
