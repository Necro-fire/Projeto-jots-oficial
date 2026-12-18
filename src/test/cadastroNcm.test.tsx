import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import Cadastro from "@/Cadastro";
import { sugestaoFiscal } from "@/lib/fiscalFoto";
import { cadastrarFoto } from "@/lib/cadastrarFoto";
import { vazio, type Ficha } from "@/lib/cadastroFoto";

const api=vi.hoisted(()=>({ler:vi.fn(async()=>"BR7750 C4 51□18-135"),rpc:vi.fn(),upload:vi.fn(),remove:vi.fn()}));
vi.mock("@/integrations/supabase/client",()=>({supabase:{rpc:api.rpc,storage:{from:()=>({
  upload:api.upload,remove:api.remove,getPublicUrl:()=>({data:{publicUrl:"teste.jpg"}})
})}}}));
vi.mock("@/lib/vitrine",async importOriginal=>({...(await importOriginal<typeof import("@/lib/vitrine")>()),compor:vi.fn(async()=>"data:image/jpeg;base64,Zm90bw=="),prepararImagem:vi.fn(async()=>({fotoDupla:"data:image/jpeg;base64,Zm90bw=="}))}));
vi.mock("@/lib/cadastroFoto",async original=>({
  ...(await original<typeof import("@/lib/cadastroFoto")>()),
  rascunhos:async()=>[],fotoLocal:async(f:File)=>f.name,
  lerFoto:api.ler,
}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.clearAllMocks()});

it.each(["Acetato","Nylon","TR90","Plástico"])("classifica %s no grupo plástico", material=>{
  expect(sugestaoFiscal(material,"Grau")).toBe("90031100");
});
it.each(["Alumínio","Metal","Titanium"])("classifica %s no grupo metal", material=>{
  expect(sugestaoFiscal(material,"Receituário")).toBe("90031910");
});

const alterar=(label:string | RegExp,value:string)=>fireEvent.change(screen.getByLabelText(label),{target:{value}});
const tocar=(name:string)=>fireEvent.click(screen.getByRole("button",{name}));
async function abrir(cadastrar=vi.fn(),podeVerCusto=false){
  await act(async()=>{render(<Cadastro integracao={{produtos:[],abrirExistente:vi.fn(),cadastrar,podeVerCusto}}/>)});
}
it("recalcula sem alterar material, permite corrigir e não assume que Solar é só armação",async()=>{
  await abrir();
  expect(screen.queryByLabelText(/Custo unitário/)).toBeNull();
  const ncm=screen.getByLabelText(/Código NCM/) as HTMLInputElement;
  tocar("Receituário");
  alterar("Material","TR90");
  expect(ncm.value).toBe("90031100");
  alterar("Material","Alumínio");
  expect(ncm.value).toBe("90031910");
  alterar("Material","Bambu");
  expect(ncm.value).toBe("");
  alterar(/Código NCM/,"9003.19.90");
  alterar("Formato","Retangular");
  expect(ncm.value).toBe("90031990");
  alterar("Material","Metal");
  expect(ncm.value).toBe("90031910");
  tocar("Solar");
  expect(ncm.value).toBe("");
  alterar("Produto para o NCM","armacao");
  expect(ncm.value).toBe("90031910");
  alterar("Produto para o NCM","completo");
  expect(ncm.value).toBe("90041000");
  tocar("Receituário");
  expect(ncm.value).toBe("90031910");
});

it("cadastra o TR90 do vídeo, com custo manual, numa só transação na matriz",async()=>{
  vi.stubGlobal("Image",class {async decode(){}});
  api.upload.mockResolvedValue({error:null});
  api.rpc.mockResolvedValue({data:[{id:"1",barcode:"100000002",filial_id:"1"}]});
  const cadastrar=vi.fn(async(f:Ficha,ncm:string)=>{await cadastrarFoto(f,ncm,true)});
  await abrir(cadastrar,true);
  for (const lado of ["haste","frente","lateral"]) {
    fireEvent.change(screen.getByLabelText("Foto da "+lado),{
      target:{files:[new File(["x"],lado+".jpg")]},
    });
    await screen.findByAltText(lado);
  }
  await screen.findByDisplayValue("BR7750");
  tocar("Basic"); tocar("Receituário");
  alterar("Material","TR90"); alterar("Cor do aro","Bege"); alterar("Cor da haste","Bege");
  alterar(/Quantidade/,"3"); alterar(/Custo unitário/,"2100");
  const salvar=screen.getByRole("button",{name:"Cadastrar na matriz sem imprimir"}) as HTMLButtonElement;
  alterar(/Código NCM/,"900");
  fireEvent.click(screen.getByRole("checkbox"));
  expect(salvar.disabled).toBe(true);
  tocar("Usar sugestão · 90031100");
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(salvar);
  await waitFor(()=>expect(api.rpc).toHaveBeenCalledTimes(1));
  expect(api.rpc).toHaveBeenCalledWith("etiquetas_matriz",{
    _acao:"sem_fila",_quantidade:3,_filial:"1",
    _dados:expect.objectContaining({referencia:"BR7750",classificacao:"C4",material_aro:"TR90",
      category:"Receituário",ncm:"90031100",custo:21,linha_venda:"Basic",retail_price:48,
      lens_size:51,bridge_size:18,temple_size:135,image_url:"teste.jpg"}),
  });
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("ignora custo sem permissão e trata duplicidade durante o envio",async()=>{
  api.upload.mockResolvedValue({error:null});
  api.rpc.mockResolvedValue({error:{code:"23505",message:"duplicate"}});
  api.remove.mockResolvedValue({});
  const f:Ficha={...vazio,model:"BR7750",classificacao:"C4",qtd:"3",tipo:"Grau",
    texto:"",haste:"1",frente:"2",lateral:"3",aro:"Bege",corHaste:"Bege",faixa:"Basic",custo:21,id:""};
  await expect(cadastrarFoto(f,"90031100",false)).rejects.toThrow(/já existe/);
  expect(api.rpc.mock.calls[0][1]._dados).not.toHaveProperty("custo");
  expect(api.remove).toHaveBeenCalledTimes(1);
});

it("releitura usa a posição no original mesmo com a haste em faixa e permite expandir sem apagar edições",async()=>{
  vi.stubGlobal("Image",class {async decode(){}});
  api.ler.mockResolvedValueOnce("3003 55□16-143 C7");
  await abrir();
  fireEvent.change(screen.getByLabelText("Foto da haste"),{
    target:{files:[new File(["x"],"haste.jpg")]},
  });
  await screen.findByDisplayValue("3003");
  for(const valor of ["C7","55","16","143"]) expect(screen.getByDisplayValue(valor)).toBeTruthy();
  const faixa=screen.getByRole("button",{name:"Reler haste"});
  const img=screen.getByAltText("Referência ampliada");
  expect(faixa.classList.contains("aspect-[5/1]")).toBe(true);
  alterar("Modelo","3003X");
  tocar("Ver foto inteira");
  expect(faixa.classList.contains("aspect-[5/1]")).toBe(false);
  tocar("Ver faixa");
  expect(screen.getByDisplayValue("3003X")).toBeTruthy();
  expect(api.ler).toHaveBeenCalledTimes(1);
  vi.spyOn(img,"getBoundingClientRect").mockReturnValue({top:100,height:300} as DOMRect);
  vi.spyOn(faixa,"getBoundingClientRect").mockReturnValue({top:210,height:80} as DOMRect);
  fireEvent.click(faixa,{detail:1,clientY:280});
  await screen.findByDisplayValue("BR7750");
  expect(api.ler).toHaveBeenLastCalledWith(expect.anything(),0.6,expect.objectContaining({lente:false}));
  expect(api.rpc).not.toHaveBeenCalled();
});

it("sugere formato e cores, respeita correção e transfere o formato para o olho na parafusada",async()=>{
  const modulo=await import("@/lib/aparencia");
  const sugestao=vi.spyOn(modulo,"analisarFoto").mockImplementation(async (_,vista)=>
    vista==="frente"?{formato:"Gatinho",aro:"Rosa"}:{corHaste:"Preto"});
  vi.stubGlobal("Image",class {async decode(){}});
  const foto=(lado:string,nome:string)=>act(async()=>{
    fireEvent.change(screen.getByLabelText("Foto da "+lado),{
      target:{files:[new File(["x"],nome+".jpg")]},
    });
  });
  try {
    await abrir();
    await foto("frente","a");
    await foto("lateral","b");
    expect(screen.getByLabelText("Formato")).toHaveValue("Gatinho");
    expect(screen.getByLabelText("Cor do aro")).toHaveValue("Rosa");
    expect(screen.getByLabelText("Cor da haste")).toHaveValue("Preto");
    alterar("Cor do aro","Vinho");
    await foto("frente","c");
    expect(screen.getByLabelText("Cor do aro")).toHaveValue("Vinho");
    alterar("Formato","Parafusada (Bucha)");
    expect(screen.queryByLabelText("Cor do aro")).toBeNull();
    expect(screen.getByLabelText("Formato do olho")).toHaveValue("Gatinho");
    alterar("Formato do olho","Oval");
    await foto("frente","d");
    expect(screen.getByLabelText("Formato do olho")).toHaveValue("Oval");
    expect(screen.getByLabelText("Material")).toHaveValue("");
  } finally {sugestao.mockRestore()}
});

it("sugere uma etiqueta por peça e separa etiquetas do saldo da matriz",async()=>{
  vi.stubGlobal("Image",class {async decode(){}});
  api.upload.mockResolvedValue({error:null});
  api.rpc.mockResolvedValue({data:[{id:"1",barcode:"100000002",filial_id:"1"}]});
  const cadastrar=vi.fn(async(f:Ficha,ncm:string,pedido?:{quantidade:number;destino:string})=>{
    await cadastrarFoto(f,ncm,false,pedido?.destino==="pc"?pedido.quantidade:undefined);
  });
  await act(async()=>{render(<Cadastro integracao={{celular:true,produtos:[],abrirExistente:vi.fn(),cadastrar}}/>)});
  for(const lado of ["haste","frente","lateral"]){
    fireEvent.change(screen.getByLabelText("Foto da "+lado),{target:{files:[new File(["x"],lado+".jpg")]}});
    await screen.findByAltText(lado);
  }
  await screen.findByDisplayValue("BR7750");
  tocar("Basic"); tocar("Receituário"); tocar("Material · A conferir");
  escolher("TR90"); escolher("Retangular"); escolher("Unissex");
  escolher("Bege"); escolher("Bege");
  expect(screen.getByLabelText(/Quantidade/)).toHaveFocus();
  alterar(/Quantidade/,"3");
  expect(screen.getByRole("button",{name:"Cadastrar e enviar 3 etiquetas ao PC"})).toBeTruthy();
  tocar("Neste aparelho");
  expect(screen.getByRole("button",{name:"Cadastrar e imprimir 3 etiquetas"})).toBeTruthy();
  tocar("Fila da matriz");
  alterar("Etiquetas","2");
  fireEvent.click(screen.getByRole("checkbox"));
  tocar("Cadastrar e enviar 2 etiquetas ao PC");
  await waitFor(()=>expect(api.rpc).toHaveBeenCalledTimes(1));
  expect(api.rpc).toHaveBeenCalledWith("etiquetas_matriz",{
    _acao:"cadastrar",_quantidade:3,_etiquetas:2,_filial:"1",
    _dados:expect.objectContaining({filial_id:"1",stock:3,referencia:"BR7750",classificacao:"C4"})
  });
});

function escolher(nome:string) {
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button",{name:nome}));
}
async function celular(){
  const cadastrar = vi.fn();
  await act(async()=>{render(<Cadastro integracao={{celular:true,produtos:[],abrirExistente:vi.fn(),cadastrar}}/>)});
  return cadastrar;
}
it("celular pede a categoria ausente e segue o percurso da parafusada sem salvar", async()=>{
  const cadastrar = await celular();
  tocar("Material · A conferir");
  escolher("Acetato");
  expect(screen.getByLabelText(/Código NCM/)).toHaveValue("");
  escolher("Receituário");
  expect(screen.getByLabelText(/Código NCM/)).toHaveValue("90031100");
  escolher("Parafusada (Parafuso)");
  escolher("Feminino");
  expect(screen.getByRole("dialog",{name:"Formato do olho"})).toBeTruthy();
  escolher("Redondo");
  escolher("Oncinha");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByLabelText(/Quantidade/)).toHaveFocus();
  expect(screen.queryByRole("button",{name:/Cor do aro/})).toBeNull();
  expect(cadastrar).not.toHaveBeenCalled();
});
it("celular permite voltar, confirmar o mesmo valor e interromper sem apagar o anterior", async()=>{
  await celular();
  tocar("Formato · A conferir");
  escolher("Quadrado");
  escolher("Campo anterior");
  escolher("Quadrado");
  escolher("Masculino");
  escolher("Voltar à ficha");
  expect(screen.getByRole("button",{name:"Formato · Quadrado"})).toBeTruthy();
  expect(screen.getByRole("button",{name:"Gênero · Masculino"})).toBeTruthy();
});
it("celular pede o tipo solar e para no NCM sem sugestão", async()=>{
  await celular();
  tocar("Solar");
  tocar("Material · A conferir");
  escolher("Bambu");
  escolher("Só a armação");
  expect(screen.getByLabelText(/Código NCM/)).toHaveFocus();
  expect(screen.queryByRole("dialog")).toBeNull();
  tocar("Produto para o NCM · Só a armação");
  escolher("Óculos de sol completos");
  expect(screen.getByLabelText(/Código NCM/)).toHaveValue("90041000");
  expect(screen.getByRole("dialog",{name:"Formato"})).toBeTruthy();
});
