import { useState } from "react";
import { afterEach, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@/test/dom";
import GraficoVendas from "./GraficoVendas";
import { resumir, type Base } from "./calculos";

afterEach(cleanup);

it("mantém as alturas proporcionais, mostra a líder e atualiza a coluna sem perder o dia selecionado",()=>{
  const agora = new Date(2026,11,4,12);
  const range = {from:new Date(2026,11,1),to:agora};
  const base:Base = {vendas:[],itens:[],produtos:[],saldos:[]};
  function vender(dia:number,filial_id:string,total:number){
    base.vendas.push({id:String(base.vendas.length),filial_id,total,created_at:new Date(2026,11,dia,10).toISOString(),
      origin:"stock",status:"concluida",payment_method:"Pix"});
  }
  vender(1,"1",1000);
  vender(2,"2",2000);
  vender(3,"1",750);
  vender(3,"2",750);
  const grafico=()=> <GraficoVendas res={resumir(base,"all",range,agora)} range={range} filial="all" preset="month"/>;
  function Simular() {
    const [,atualizar]=useState(0);
    return <><button onClick={()=>atualizar(1)}>Nova venda</button>{grafico()}</>;
  }
  render(<Simular/>);
  const hastes=Array.from(document.querySelectorAll<HTMLElement>(".jc-haste"));
  expect(hastes.slice(0,4).map(h=>h.style.height)).toEqual(["50%","100%","75%","0%"]);
  expect(screen.getByRole("button",{name:/05\/12 · Data futura/}).hasAttribute("disabled")).toBe(true);
  fireEvent.click(screen.getByRole("button",{name:/03\/12 .*Empate/}));
  expect(screen.getByText("03/12 · R$ 1.500,00")).toBeTruthy();
  vender(3,"2",250);
  fireEvent.click(screen.getByText("Nova venda"));
  expect(screen.getByText("03/12 · R$ 1.750,00")).toBeTruthy();
  expect(screen.getByText("Teresina liderou")).toBeTruthy();
  fireEvent.click(screen.getByRole("button",{name:"Coluna anterior"}));
  expect(screen.getByText("02/12 · R$ 2.000,00")).toBeTruthy();
});
