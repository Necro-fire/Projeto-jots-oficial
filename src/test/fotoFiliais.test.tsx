import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {svgEtiqueta} from "@/lib/etiquetaJ";
import Cadastro from "@/Cadastro";
import { idadePelaLente, dadosLentes } from "@/lib/especificacaoFoto";
import { descricaoVariacao, lerVariacao } from "@/lib/variacaoAcessorio";
import { referenciaAcessorio } from "@/lib/etiquetaAcessorio";

afterEach(cleanup);

const iniciar = (podeVerCusto=true) => render(<Cadastro integracao={{
  produtos:[], custos:{Promocional:7.11,Basic:8.22,Premium:9.33,Gold:10.44}, podeVerCusto,
  cadastrar:vi.fn(), abrirExistente:vi.fn(),
}}/>);
const tocar=(name:string)=>fireEvent.click(screen.getByRole("button",{name}));
const editar=(nome:string|RegExp,value:string)=>fireEvent.change(screen.getByLabelText(nome),{target:{value}});

it("linha define o custo da ficha e descarta o ajuste anterior ao mudar de linha",()=>{
  iniciar();
  const custo = () => screen.getByLabelText(/Custo unitário/);
  tocar("Promocional");
  expect(custo()).toHaveValue("7,11");
  tocar("Basic");
  expect(custo()).toHaveValue("8,22");
  editar(/Custo unitário/,"646");
  expect(custo()).toHaveValue("6,46");
  tocar("Usar custo da linha Basic");
  expect(custo()).toHaveValue("8,22");
  editar(/Custo unitário/,"622");
  editar(/Custo unitário/,"0");
  expect(custo()).toHaveValue("8,22");
  editar(/Custo unitário/,"610");
  editar(/Custo unitário/,"");
  expect(custo()).toHaveValue("8,22");
  editar(/Custo unitário/,"622");
  tocar("Premium");
  expect(custo()).toHaveValue("9,33");
  tocar("Gold");
  expect(custo()).toHaveValue("10,44");
});

it("cadastro sem acesso não exibe nem edita o custo",()=>{
  iniciar(false);
  tocar("Premium");
  expect(screen.queryByText(/custo/i)).toBeNull();
  expect(screen.queryByDisplayValue("9,33")).toBeNull();
});

it("o tamanho 50 fica em aberto e a escolha manual prevalece",()=>{
  expect(idadePelaLente("")).toBeUndefined();
  expect(idadePelaLente("49")).toBe("Infantil");
  expect(idadePelaLente("50")).toBeUndefined();
  expect(idadePelaLente("51")).toBe("Adulto");
  iniciar();
  editar("Olho (mm)","49");
  tocar("Adulto");
  editar("Olho (mm)","48");
  expect(screen.getByRole("button",{name:"Adulto"})).toHaveAttribute("aria-pressed","true");
  tocar("Voltar à sugestão");
  expect(screen.getByRole("button",{name:"Infantil"})).toHaveAttribute("aria-pressed","true");
});

it("as imagens opcionais ficam fora do JSON de acessórios do clip-on",()=>{
  expect(JSON.parse(dadosLentes([{tipo:"Azul",cor:"",foto:"blob:teste"},{tipo:"",cor:""}])))
    .toEqual([{tipo:"Azul",cor:""},{tipo:"",cor:""}]);
  expect(()=>dadosLentes([])).toThrow();
  expect(()=>dadosLentes(Array(11).fill({tipo:"",cor:""}))).toThrow();
});

it("mantém as duas medidas ao reabrir e reimprimir cada parafuso",()=>{
  const medidas=descricaoVariacao("Parafusos","Fenda","",{...lerVariacao(""),variacaoRosca:"1.4",variacaoComprimento:"3.2"});
  expect(lerVariacao(medidas)).toMatchObject({variacaoRosca:"1.4",variacaoComprimento:"3.2"});
  const p={model:"Parafuso",categoria_acessorio:"Parafusos",tipo_acessorio:"Fenda"};
  expect(referenciaAcessorio({...p,variacao_acessorio:medidas})).toBe("FENDA 1.4 X 3.2 MM");
  expect(referenciaAcessorio(p)).toBe("PARAFUSO");
  expect(svgEtiqueta({modelo:referenciaAcessorio({...p,variacao_acessorio:medidas}),barcode:"123456789",quantidade:1})).toContain("<rect");
});
