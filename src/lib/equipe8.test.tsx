import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import Cadastro from "@/Cadastro";
import { sugestaoFiscal } from "@/lib/fiscalFoto";
import { cadastrarFoto } from "@/lib/cadastrarFoto";
import { vazio, type Ficha } from "@/lib/cadastroFoto";

const api=vi.hoisted(()=>({ler:vi.fn(async()=>"BR7750 C4 51□18-135"),rpc:vi.fn(),upload:vi.fn(),remove:vi.fn()}));
vi.mock("@/integrations/supabase/client",()=>({supabase:{rpc:api.rpc,storage:{from:()=>({
  upload:api.upload,remove:api.remove,getPublicUrl:()=>({data:{publicUrl:"teste.jpg"}})
})}}}));
vi.mock("@/lib/vitrine",()=>({prepararImagem:vi.fn(async()=>({fotoDupla:"data:image/jpeg;base64,Zm90bw=="}))}));
vi.mock("@/lib/cadastroFoto",async original=>({
  ...(await original<typeof import("@/lib/cadastroFoto")>()),
  rascunhos:async()=>[],fotoLocal:async(f:File)=>f.name,
  lerFoto:api.ler,
}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.clearAllMocks()});
const alterar=(label:string | RegExp,value:string)=>fireEvent.change(screen.getByLabelText(label),{target:{value}});
const tocar=(name:string)=>fireEvent.click(screen.getByRole("button",{name}));
import EquipeMatriz from "@/components/EquipeMatriz";
vi.mock("@/contexts/AuthContext",()=>({useAuth:()=>({profile:{nome:"Equipe"},signOut:vi.fn()})}));
it("abre cadastro restrito e mostra código e número do pedido após resposta",async()=>{
  vi.stubGlobal("Image",class {async decode(){}});
  vi.stubGlobal("scrollTo",vi.fn());
  api.upload.mockResolvedValue({error:null});
  api.rpc.mockImplementation(async(nome,{_acao})=>({data:_acao==="acesso"?true:_acao==="consultar"?false:[{id:"1",barcode:"100000002",filial_id:"1",pedido:38}]}));
  await act(async()=>{render(<EquipeMatriz/>)});
  for(const lado of ["haste","frente","lateral"]){
    fireEvent.change(screen.getByLabelText("Foto da "+lado),{target:{files:[new File(["x"],lado+".jpg")]}});
    await screen.findByAltText(lado);
  }
  await screen.findByDisplayValue("BR7750");
  tocar("Basic"); tocar("Receituário"); tocar("Material · A conferir");
  tocar("TR90"); tocar("Retangular"); tocar("Unissex");
  tocar("Bege"); tocar("Bege");
  alterar(/Quantidade/,"3");
  expect(screen.getByRole("button",{name:"Cadastrar e enviar 3 etiquetas ao PC"})).toBeTruthy();
  expect(screen.queryByText("Neste aparelho")).toBeNull();
  expect(screen.queryByText(/Custo/)).toBeNull();
  fireEvent.click(screen.getByRole("checkbox",{name:/Conferi as fotos/}));
  tocar("Cadastrar e enviar 3 etiquetas ao PC");
  await screen.findByText(/Pedido #38/);
  expect(screen.getByText(/100000002/)).toBeTruthy();
  const envio=api.rpc.mock.calls.filter(([,p])=>p._acao==="cadastrar");
  expect(envio).toHaveLength(1);
  expect(envio[0][0]).toBe("jots_foto_v8");
  expect(envio[0][1]._dados).not.toHaveProperty('custo');
  tocar("Cadastrar próxima armação");
  expect(screen.queryByText(/Pedido #38/)).toBeNull();
});
