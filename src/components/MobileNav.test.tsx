import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { MobileNav } from "./MobileNav";
vi.mock("@/contexts/AuthContext",()=>({useAuth:()=>({hasPermission:(m:string)=>m!=="estoque"})}));
describe("Atalhos no celular",()=>{
  it("respeita permissões e sinaliza a tela ativa",()=>{
    render(<MemoryRouter initialEntries={["/pdv"]}><MobileNav /></MemoryRouter>);
    expect(screen.queryByRole("link",{name:"Estoque"})).toBeNull();
    const pdv=screen.getByRole("link",{name:"PDV"});
    expect(pdv).toHaveAttribute("aria-current","page");
    const vendas=screen.getByRole("link",{name:"Vendas"});
    fireEvent.click(vendas);
    expect(vendas).toHaveAttribute("aria-current","page");
    expect(pdv).not.toHaveAttribute("aria-current");
  });
});
