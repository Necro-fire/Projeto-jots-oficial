import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import Cadastro from "@/Cadastro";
import { conferir } from "@/lib/conferencia";
import { vazio, sugestoes, type Ficha } from "@/lib/cadastroFoto";
import { dicasValidas, exemplo, type Vetores } from "@/lib/iaJots";

const api=vi.hoisted(()=>({ler:vi.fn()}));
vi.mock("@/lib/cadastroFoto",async original=>({
  ...(await original<typeof import("@/lib/cadastroFoto")>()),fotoLocal:async(f:File)=>f.name, lerFoto:api.ler,
}));
vi.mock("@/lib/aparencia",()=>({analisarFoto:async (_:string,vista:string,vetores:Vetores)=>{
  if(vista==="frente"){vetores.forma=[120,95,90];vetores.frente=[99,30,20]}
  else vetores.lateral=[30,30,30];
  return {};
}}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.resetAllMocks();vi.useRealTimers()});
const editar=(campo:string|RegExp,value:string)=>fireEvent.change(screen.getByLabelText(campo),{target:{value}});
const tocar=(name:string|RegExp)=>fireEvent.click(screen.getByRole("button",{name}));
const foto=(lado:string,nome=lado)=>act(async()=>{
  fireEvent.change(screen.getByLabelText("Foto da "+lado),{target:{files:[new File(["x"],nome+".jpg")]}});
});
function iniciar(ia?:()=>Promise<Record<string,string>>){
  vi.stubGlobal("Image",class{async decode(){}});
  const cadastrar=vi.fn(async()=>{});
  render(<Cadastro integracao={{produtos:[],cadastrar,abrirExistente:vi.fn(),filial:"2",ia}}/>);
  return cadastrar;
}
it("lente com material e medidas não inventa o C",()=>{
  const l=conferir("","100% NYLON\nSL6153 48□19-142 C5");
  expect(l.campos).toEqual({model:"SL6153",classificacao:"",lens_size:"48",bridge_size:"19",temple_size:"142"});
  expect(conferir("SL6153 C2","SL6153 48□19-142").campos.classificacao).toBe("C2");
});
it("mantém a digitação, inclusive um campo apagado, e aproveita as outras medidas",async()=>{
  iniciar();
  let resolver!:(s:string)=>void;
  api.ler.mockImplementationOnce(()=>new Promise(r=>{resolver=r}));
  await foto("haste");
  expect(screen.getByLabelText("Modelo")).toBeEnabled();
  editar("Modelo","SL6153");editar("Código C","C3");editar("Olho (mm)","52");editar("Olho (mm)","");
  await act(async()=>resolver("BR7788 51□18-140 C1"));
  expect(screen.getByLabelText("Modelo")).toHaveValue("SL6153");
  expect(screen.getByLabelText("Código C")).toHaveValue("C3");
  expect(screen.getByLabelText("Olho (mm)")).toHaveValue(null);
  expect(screen.getByLabelText("Ponte (mm)")).toHaveValue(18);
});
it("avança para a lente após o prazo da haste e ignora a resposta vencida",async()=>{
  vi.useFakeTimers();iniciar();
  let resolver!:(s:string)=>void;
  api.ler.mockImplementationOnce(()=>new Promise(r=>{resolver=r})).mockResolvedValueOnce("SL6153 48□19-142");
  await foto("haste");await foto("lente");
  await act(async()=>vi.advanceTimersByTimeAsync(8100));
  await act(async()=>resolver("BR7720 C2"));
  expect(screen.getByLabelText("Modelo")).toHaveValue("SL6153");
  expect(screen.getByLabelText("Código C")).toHaveValue("");
  expect(screen.queryByText(/Já pode digitar/)).toBeNull();
});
it("confirma e envia exatamente uma vez com leitura travada",async()=>{
  const cadastrar=iniciar();
  let resolver!:(s:string)=>void;
  api.ler.mockImplementationOnce(()=>new Promise(r=>{resolver=r}));
  await foto("haste");await foto("frente");await foto("lateral");
  editar("Modelo","SL6153");editar("Código C","C3");tocar("Basic");tocar("Receituário");editar("Material","Nylon");
  editar("Cor do aro","Rosa");editar("Cor da haste","Rosa");editar(/Quantidade/,"2");
  fireEvent.click(screen.getByLabelText(/Conferi as fotos/));
  expect(api.ler.mock.calls[0][2].signal.aborted).toBe(true);
  await act(async()=>resolver("BR7788 51□18-140 C1"));
  await act(async()=>{tocar("Cadastrar e imprimir 2 etiquetas")});
  expect(cadastrar).toHaveBeenCalledTimes(1);
  expect(cadastrar).toHaveBeenCalledWith(expect.objectContaining({model:"SL6153",classificacao:"C3"}),"90031100",{destino:"aqui",quantidade:2});
});
it("só recomenda campos estáveis do mesmo modelo e não reaproveita cor nem custo",()=>{
  const ficha:Ficha={...vazio,id:"1",model:"SL6153",tipo:"Grau",classificacao:"C4",qtd:"",frente:"",haste:"",aro:"",corHaste:"",texto:""};
  const p={...ficha,id:"2",classificacao:"C2",genero:"Unissex",aro:"Rosa",lens_size:"48",custo:99};
  expect(sugestoes([p,{...p,id:"3",classificacao:"C1",lens_size:"49"}],ficha)).toEqual({genero:"Unissex"});
  expect(sugestoes([{...p,tipo:"Solar"}],ficha)).toEqual({});
});
it("filtra dados de fora da lista e só ensina escolhas explícitas com imagem válida",()=>{
  expect(dicasValidas({aro:"Rosa",custo:40,genero:"???",classificacao:"C1"})).toEqual({aro:"Rosa"});
  const v={frente:[190,60,70]};
  expect(exemplo({aro:"Rosa",genero:"Feminino",corHaste:"Preto"} as Ficha,v,new Set(["genero","aro"]))).toEqual({vetores:v,campos:["aro"]});
});
it("separa as sugestões das escolhas e deixa corrigir antes de salvar",async()=>{
  const ia=vi.fn(async()=>({genero:"Unissex",formato:"Redondo",aro:"Rosa"}));
  iniciar(ia);
  await foto("frente");
  editar("Cor do aro","Preto");
  fireEvent.click(await screen.findByRole("button",{name:/Usar sugestões/}));
  expect(screen.getByLabelText("Cor do aro")).toHaveValue("Preto");
  expect(screen.getByLabelText("Gênero")).toHaveValue("Unissex");
  editar("Gênero","Feminino");
  expect(screen.getByLabelText("Gênero")).toHaveValue("Feminino");
  expect(ia).toHaveBeenCalledWith("2",expect.objectContaining({forma:[120,95,90]}),expect.anything());
});
it("ao atingir o prazo, aproveita os dados seguros sem substituir a edição manual",async()=>{
  vi.useFakeTimers();iniciar();
  api.ler.mockImplementationOnce((_,__,opcoes)=>{
    opcoes.parcial("8123 50 21-146 C2");
    return new Promise(()=>{});
  });
  await foto("haste");
  editar("Código C","C4");
  await act(async()=>vi.advanceTimersByTimeAsync(8100));
  expect(screen.getByLabelText("Modelo")).toHaveValue("8123");
  expect(screen.getByLabelText("Código C")).toHaveValue("C4");
  expect(screen.getByLabelText("Haste (mm)")).toHaveValue(146);
});
