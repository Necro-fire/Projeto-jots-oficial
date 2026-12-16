import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Cadastro from "@/Cadastro";
import { vazio, type Ficha } from "@/lib/cadastroFoto";

afterEach(cleanup);
it("abre a ficha da matriz quando o código e o C já existem, inclusive com espaço na referência", () => {
  const p: Ficha = {...vazio, id:"matriz-1", model:"MY 4246", classificacao:"C2", frente:"",haste:"",texto:"",aro:"",corHaste:"",qtd:"4"};
  const abrirExistente=vi.fn();
  render(<Cadastro integracao={{produtos:[p], abrirExistente, cadastrar:vi.fn()}}/>);
  fireEvent.change(screen.getByLabelText("Modelo"),{target:{value:"MY4246"}});
  fireEvent.change(screen.getByLabelText("Código C"),{target:{value:"C1"}});
  expect(screen.queryByText(/já está na matriz/)).toBeNull();
  fireEvent.change(screen.getByLabelText("Código C"),{target:{value:"C2"}});
  fireEvent.click(screen.getByRole("button",{name:"Abrir ficha para ajustar a quantidade"}));
  expect(abrirExistente).toHaveBeenCalledWith("matriz-1");
});
