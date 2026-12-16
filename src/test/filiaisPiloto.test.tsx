import { afterEach, it, expect, vi } from "vitest";
import { cleanup, render, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PainelFiliais from "@/components/PainelFiliais";
import { FilaEtiquetas } from "@/components/EtiquetasMatriz";
import { inserirProduto } from "@/lib/inserirProduto";
import type { DbProduct } from "@/hooks/useSupabaseData";

const api = vi.hoisted(() => ({ rpc: vi.fn(), channel: vi.fn(), removeChannel: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: api.rpc, channel: api.channel, removeChannel: api.removeChannel, storage: { from: vi.fn() } },
}));
vi.mock("@/lib/etiquetaJ", () => ({ imprimir: vi.fn(), despacharNaElgin: vi.fn(), svgEtiqueta: vi.fn(() => "") }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const produto = (id: string, filial: string, ref: string) =>
  ({ id, filial_id: filial, referencia: ref, model: ref, classificacao: "C1", is_acessorio: false, status: "active",
     stock: 2, category: "Solar", linha_venda: "", custo: 0 }) as unknown as DbProduct;

function painel(filialAtual: string) {
  api.rpc.mockImplementation(async (_n: string, p: { _acao?: string }) => ({ data: p._acao === "listar" ? [] : 1 }));
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <PainelFiliais filialAtual={filialAtual} produtos={[produto("a", "1", "MATRIZ1"), produto("b", "2", "FILIAL2"), produto("c", "3", "FILIAL3")]}
        celular={false} carregando={false} atualizar={async () => {}} editar={vi.fn()} />
    </QueryClientProvider>,
  );
}

it("em Todas mostra uma fila por filial, sem seletor, cada uma com a sua consulta", async () => {
  painel("all");
  for (const t of ["Filial 1 · Matriz", "Filial 2", "Filial 3"]) expect(await screen.findByText("Fila de etiquetas · " + t)).toBeTruthy();
  expect(screen.queryByRole("group", { name: /Filial do cadastro/ })).toBeNull();
  expect(screen.getAllByRole("button", { name: "Receber do celular" })).toHaveLength(3);
  for (const f of ["1", "2", "3"])
    await waitFor(() => expect(api.rpc).toHaveBeenCalledWith("etiquetas_matriz", { _acao: "listar", _filial: f }));
});

it("com uma filial selecionada não mostra o seletor e abre o cadastro em janela", async () => {
  painel("2");
  expect(await screen.findByText("Fila de etiquetas · Filial 2")).toBeTruthy();
  expect(screen.queryByText("Fila de etiquetas · Filial 3")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Cadastrar por foto" }));
  const janela = await screen.findByRole("dialog");
  expect(within(janela).getByText("Cadastrar por foto")).toBeTruthy();
  expect(within(janela).getByText("Filial 2")).toBeTruthy();
  expect(within(janela).getByRole("button", { name: /Cadastrar na Filial 2/ })).toBeTruthy();
});

it("a estação de cada filial ouve o próprio canal", async () => {
  const canal = { on: vi.fn(() => canal), subscribe: vi.fn() };
  api.channel.mockReturnValue(canal);
  api.rpc.mockImplementation(async (_n: string, p: { _acao?: string }) => ({ data: p._acao === "listar" ? [] : [] }));
  render(<QueryClientProvider client={new QueryClient()}><FilaEtiquetas estacao filial="3" /></QueryClientProvider>);
  fireEvent.click(await screen.findByRole("button", { name: "Receber do celular" }));
  await waitFor(() => expect(api.channel).toHaveBeenCalledWith("jots-fila-3", { config: { private: true } }));
  await waitFor(() => expect(api.rpc).toHaveBeenCalledWith("proxima_etiqueta_matriz", expect.objectContaining({ _filial: "3" })), { timeout: 4000 });
});

it("o cadastro envia a filial escolhida e recusa filial fora de 1, 2 e 3", async () => {
  api.rpc.mockResolvedValue({ data: [{ id: "x", filial_id: "3", barcode: "1" }], error: null });
  await inserirProduto({ filial_id: "3" }, ["3"], 2);
  expect(api.rpc).toHaveBeenCalledWith("etiquetas_matriz", expect.objectContaining({ _filial: "3", _acao: "sem_fila" }));
  await expect(inserirProduto({}, ["4"], 1)).rejects.toThrow(/filial/);
  await expect(inserirProduto({}, ["1", "2"], 1)).rejects.toThrow(/filial/);
});

it("começa minimizado, lembra a escolha por filial e não desmonta a fila ao minimizar", async () => {
  localStorage.clear();
  painel("all");
  const botoes = await screen.findAllByRole("button", { name: /cadastro por foto e etiquetas/ });
  expect(botoes).toHaveLength(3);
  botoes.forEach(b => expect(b.getAttribute("aria-expanded")).toBe("false"));
  expect(document.getElementById("painel-2")!.className).toContain("hidden");
  fireEvent.click(botoes[1]);
  expect(botoes[1].getAttribute("aria-expanded")).toBe("true");
  expect(document.getElementById("painel-2")!.className).not.toContain("hidden");
  expect(localStorage.getItem("jots-painel-2")).toBe("1");
  expect(localStorage.getItem("jots-painel-1")).toBeNull();
  fireEvent.click(botoes[1]);
  expect(screen.getByText("Fila de etiquetas · Filial 2")).toBeTruthy();
  cleanup();
  painel("2");
  expect((await screen.findByRole("button", { name: /cadastro por foto e etiquetas/ })).getAttribute("aria-expanded")).toBe("false");
});
