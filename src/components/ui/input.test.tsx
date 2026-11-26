import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@/test/dom";
import { Input } from "./input";

afterEach(cleanup);

const campo = () => document.querySelector("input")!;

describe("Input numérico", () => {
  it("tira o foco na rolagem do mouse, para o navegador não mudar o valor", () => {
    render(<Input type="number" defaultValue="5" />);
    campo().focus();
    fireEvent.wheel(campo(), { deltaY: -100 });
    expect(document.activeElement).not.toBe(campo());
  });

  it("impede as teclas para cima e para baixo", () => {
    render(<Input type="number" defaultValue="5" />);
    expect(fireEvent.keyDown(campo(), { key: "ArrowUp" })).toBe(false);
    expect(fireEvent.keyDown(campo(), { key: "ArrowDown" })).toBe(false);
  });

  it("continua aceitando digitação e as outras teclas", () => {
    const aoDigitar = vi.fn();
    render(<Input type="number" onChange={(e) => aoDigitar(e.target.value)} />);
    for (const key of ["7", "Backspace", "Tab", "Enter", "ArrowLeft", "ArrowRight"]) {
      expect(fireEvent.keyDown(campo(), { key })).toBe(true);
    }
    fireEvent.change(campo(), { target: { value: "12" } });
    expect(aoDigitar).toHaveBeenCalledWith("12");
  });

  it("mantém os eventos que a tela passar para o campo", () => {
    const onWheel = vi.fn();
    const onKeyDown = vi.fn();
    render(<Input type="number" onWheel={onWheel} onKeyDown={onKeyDown} />);
    fireEvent.wheel(campo());
    fireEvent.keyDown(campo(), { key: "Enter" });
    expect(onWheel).toHaveBeenCalledTimes(1);
    expect(onKeyDown).toHaveBeenCalledTimes(1);
  });

  it("não altera o comportamento dos campos de texto", () => {
    render(<Input />);
    campo().focus();
    fireEvent.wheel(campo(), { deltaY: -100 });
    expect(document.activeElement).toBe(campo());
    expect(fireEvent.keyDown(campo(), { key: "ArrowUp" })).toBe(true);
  });
});
