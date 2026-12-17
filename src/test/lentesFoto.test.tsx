import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import Cadastro from "@/Cadastro";
import { camposDaLente, dadosLentes, lerLentesClip, opcoesSolar, coresClip } from "@/lib/especificacaoFoto";
import { TIPOS_LENTE, CORES_LENTE_CLIPON } from "@/data/productConstants";
import { LENTES_SOLAR_CORES } from "@/data/accessoryConstants";
import { fotosExtras } from "@/lib/montagemClip";
import { applyProductFilters, createEmptyFilters } from "@/lib/productFilterLogic";

afterEach(cleanup);
function abrir(celular = true) {
  render(<Cadastro integracao={{
    celular, produtos:[], podeVerCusto:false, cadastrar:vi.fn(), abrirExistente:vi.fn(),
  }}/>);
}
const tocar=(name:string)=>fireEvent.click(screen.getByRole("button",{name}));
const editar=(nome:string,value:string)=>fireEvent.change(screen.getByLabelText(nome),{target:{value}});
const escolha=(name:string, opcao:string)=>within(screen.getByRole("group",{name})).getByRole("button",{name:opcao});

it("mantém as cores antigas, os acabamentos e as opções do cadastro de lentes",()=>{
  expect(opcoesSolar).toEqual(expect.arrayContaining([...TIPOS_LENTE,...LENTES_SOLAR_CORES]));
  expect(coresClip).toEqual(expect.arrayContaining([...CORES_LENTE_CLIPON,...LENTES_SOLAR_CORES]));
});

it.each([true,false])("Solar sem polarização presumida, com correção e troca de categoria, celular %s",celular=>{
  abrir(celular);
  tocar("Solar");
  editar("Cor da lente","Marrom Degradê");
  const estado=(opcao:string)=>escolha("Lente polarizada?",opcao);
  expect(estado("Não")).toHaveAttribute("aria-pressed","false");
  fireEvent.click(estado("Sim"));
  fireEvent.click(estado("Não"));
  expect(estado("Não")).toHaveAttribute("aria-pressed","true");
  expect(estado("Sim")).toHaveAttribute("aria-pressed","false");
  fireEvent.click(estado("Não"));
  expect(estado("Não")).toHaveAttribute("aria-pressed","false");
  tocar("Receituário");
  expect(screen.queryByLabelText("Cor da lente")).toBeNull();
  expect(camposDaLente("Receituário","Azul","Sim")).toEqual({tipo_lente:"",polarizado:""});
  expect(camposDaLente("Solar","Preto Total","Não")).toEqual({tipo_lente:"Preto Total",polarizado:"Não"});
});

it("uma escolha por capa e confirmação ao reduzir inclusive quando só a polarização foi preenchida",()=>{
  abrir();
  tocar("Clip-on");
  editar("Lentes extras","3");
  editar("Cor da lente 1","Preto");
  editar("Cor da lente 2","Cinza");
  fireEvent.click(escolha("Lente 1 polarizada?","Sim"));
  fireEvent.click(escolha("Lente 2 polarizada?","Não"));
  fireEvent.click(escolha("Lente 3 polarizada?","Não"));
  editar("Lentes extras","2");
  tocar("Manter");
  expect(escolha("Lente 3 polarizada?","Não")).toHaveAttribute("aria-pressed","true");
  editar("Lentes extras","2");
  tocar("Remover lentes");
  expect(escolha("Lente 1 polarizada?","Sim")).toHaveAttribute("aria-pressed","true");
  expect(escolha("Lente 2 polarizada?","Não")).toHaveAttribute("aria-pressed","true");
  expect(screen.getByLabelText("Cor da lente 2")).toHaveValue("Cinza");
  expect(screen.queryByLabelText("Cor da lente 3")).toBeNull();
});

it("não mistura o Solar e as lentes do Clip-on, com ou sem fotos",()=>{
  const dados = [{tipo:"Colorido",cor:"Verde G15",polarizado:"Sim"},{tipo:"Preto Total",cor:"Preto",polarizado:"Não"}];
  const fotos = [dados[0],{...dados[1],foto:"blob:teste"}];
  const salvo=camposDaLente("Clip-on","Azul","Sim",fotos);
  expect(salvo.polarizado).toBe("");
  expect(lerLentesClip(salvo.tipo_lente)).toEqual(dados);
  expect(salvo.tipo_lente).not.toContain("blob:");
  expect(fotosExtras(fotos)).toEqual([{numero:2,src:"blob:teste",legenda:"Preto Total"}]);
  expect(camposDaLente("Solar","Cinza","Não",fotos)).toEqual({tipo_lente:"Cinza",polarizado:"Não"});
  expect(()=>dadosLentes([{tipo:"Azul",cor:"",polarizado:"talvez"}])).toThrow();
});

it("os filtros de cor e polarização devem coincidir na mesma lente e manter o histórico sem resposta",()=>{
  const produtos=[
    {model:"Kit",tipo_lente:dadosLentes([{tipo:"Colorido",cor:"Rosa",polarizado:"Não"},{tipo:"Colorido",cor:"Verde",polarizado:"Sim"}])},
    {model:"Antigo",tipo_lente:'[{"tipo":"Rosa","cor":"Rosa"}]'},
    {model:"Solar",tipo_lente:"Rosa",polarizado:"Sim"},
  ];
  const filtrar=(cor:string,polarizado:string[])=>applyProductFilters(produtos,{
    ...createEmptyFilters(),tipoLente:[cor],polarizado,
  }).map(p=>p.model);
  expect(filtrar("Rosa",["Sim"])).toEqual(["Solar"]);
  expect(filtrar("Rosa",["Não"])).toEqual(["Kit"]);
  expect(filtrar("Rosa",[])).toEqual(["Kit","Antigo","Solar"]);
  expect(filtrar("Verde",["Sim"])).toEqual(["Kit"]);
});
