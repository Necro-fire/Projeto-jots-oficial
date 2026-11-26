import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ProductFormDialog } from "@/components/ProductFormDialog";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@/test/dom";
import type { DbProduct } from "@/hooks/useSupabaseData";

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  toast: { error: vi.fn(), info: vi.fn(), success: vi.fn() },
}));

vi.mock("sonner", () => ({ toast: mocks.toast }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ hasPermission: () => true }) }));
vi.mock("@/contexts/FilialContext", () => ({
  useFilial: () => ({ selectedFilial: "all", filiais: [{ id: "1", name: "Matriz" }] }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: mocks.rpc,
    from: () => {
      const consulta: Record<string, unknown> = {};
      for (const nome of ["select", "eq", "neq", "limit"]) consulta[nome] = () => consulta;
      consulta.maybeSingle = async () => ({ data: null, error: null });
      return consulta;
    },
  },
}));

const estojo = (extra: Partial<DbProduct> = {}) => ({
  id: "e1", code: "000002", referencia: "42023200", model: "ESTOJO COURO", category: "Acessório", is_acessorio: true,
  retail_price: 10, custo: 4, description: "", ncm: "42023200", stock: 20, image_url: "", filial_id: "1", barcode: "789",
  status: "active", categoria_acessorio: "Estojos", tipo_acessorio: "Couro", tipo_venda: "Unidade",
  personalizado: true, acrescimo_personalizado: 2, ...extra,
}) as unknown as DbProduct;

beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); });
beforeEach(() => {
  mocks.rpc.mockReset().mockResolvedValue({ data: [{ id: "e1", filial_id: "1" }], error: null });
  Object.values(mocks.toast).forEach((f) => f.mockReset());
});
afterEach(cleanup);

const abrir = (product: DbProduct) => render(<ProductFormDialog open onOpenChange={vi.fn()} product={product} />);
const chave = () => screen.getByText("Personalizado?").parentElement!.querySelector('[role="switch"]')!;
const campoAcrescimo = () =>
  screen.getByText("Acréscimo por unidade (R$)").parentElement!.querySelector("input")!;
const salvar = () => fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
const assentar = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });
const dadosSalvos = async () => {
  await waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(1));
  return mocks.rpc.mock.calls[0][1]._dados;
};

describe("opção Personalizado no cadastro", () => {
  it("reabre ligada, com o acréscimo salvo", () => {
    abrir(estojo());
    expect(chave().getAttribute("aria-checked")).toBe("true");
    expect(campoAcrescimo().value).toContain("2,00");
  });

  it("salvar grava a opção e o acréscimo", async () => {
    abrir(estojo());
    salvar();
    expect(await dadosSalvos()).toMatchObject({ personalizado: true, acrescimo_personalizado: 2 });
  });

  it("ligar e informar o valor grava os dois", async () => {
    abrir(estojo({ personalizado: false, acrescimo_personalizado: 0 }));
    expect(chave().getAttribute("aria-checked")).toBe("false");
    fireEvent.click(chave());
    fireEvent.change(campoAcrescimo(), { target: { value: "350" } });
    salvar();
    expect(await dadosSalvos()).toMatchObject({ personalizado: true, acrescimo_personalizado: 3.5 });
  });

  it("desligar grava desligada e zera o acréscimo", async () => {
    abrir(estojo());
    fireEvent.click(chave());
    salvar();
    expect(await dadosSalvos()).toMatchObject({ personalizado: false, acrescimo_personalizado: 0 });
  });

  it("ligada sem valor não salva", async () => {
    abrir(estojo({ acrescimo_personalizado: 0 }));
    salvar();
    await assentar();
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.toast.error).toHaveBeenCalledWith("Informe o acréscimo por unidade da personalização");
  });
});
