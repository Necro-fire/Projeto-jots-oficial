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

function painel(filialAtual: string,foto="") {
  api.rpc.mockImplementation(async (nome: string, p: { _acao?: string }) => ({
    data: nome === "jots_custos_sugeridos" ? { Premium: 9.33 } : p._acao === "listar" ? [] : 1,
  }));
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <PainelFiliais foto={foto} filialAtual={filialAtual} produtos={[produto("a", "1", "MATRIZ1"), produto("b", "2", "FILIAL2"), produto("c", "3", "FILIAL3")]}
        celular={false} carregando={false} atualizar={async () => {}} editar={vi.fn()} />
    </QueryClientProvider>,
  );
}

it("Todas mostra o catálogo sem painéis nem consultas às filas das filiais", () => {
  const {container}=painel("all");
  expect(container.querySelector("section")).toBeNull();
  expect(screen.queryByText(/Fila de etiquetas/)).toBeNull();
  expect(api.rpc).not.toHaveBeenCalled();
});

it("em Todas abre só a ficha escolhida, sem iniciar uma estação de impressão",async()=>{
  painel("all","2");
  expect(await screen.findByRole("button",{name:/Cadastrar na Filial 2/})).toBeTruthy();
  fireEvent.click(screen.getByRole("button",{name:"Premium"}));
  await waitFor(() => expect(screen.getByLabelText(/Custo unitário/)).toHaveValue("9,33"));
  expect(screen.queryByText(/Fila de etiquetas/)).toBeNull();
  expect(api.rpc).not.toHaveBeenCalledWith("etiquetas_matriz",expect.anything());
});

it("com uma filial selecionada não mostra o seletor e abre o cadastro em janela", async () => {
  painel("2","2");
  expect(await screen.findByText("Fila de etiquetas · Filial 2")).toBeTruthy();
  expect(screen.queryByText("Fila de etiquetas · Filial 3")).toBeNull();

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

it("recolher o painel mantém a recepção ativa da filial selecionada",async()=>{
  const canal={on:vi.fn(()=>canal),subscribe:vi.fn()};
  api.channel.mockReturnValue(canal);
  api.rpc.mockResolvedValue({data:[]});
  const client=new QueryClient();
  const tela=(expandido:boolean)=><QueryClientProvider client={client}>
    <PainelFiliais filialAtual="2" expandido={expandido} produtos={[]} celular={false}
      carregando={false} atualizar={async()=>{}} editar={vi.fn()} />
  </QueryClientProvider>;
  const {rerender}=render(tela(false));
  expect(screen.queryByRole("button",{name:"Receber do celular"})).toBeNull();
  rerender(tela(true));
  fireEvent.click(await screen.findByRole("button",{name:"Receber do celular"}));
  expect(await screen.findByText("Aguardando o celular")).toBeVisible();
  rerender(tela(false));
  expect(screen.getByText("Aguardando o celular")).not.toBeVisible();
  expect(api.removeChannel).not.toHaveBeenCalled();
  rerender(tela(true));
  expect(screen.getByText("Aguardando o celular")).toBeVisible();
  expect(api.channel).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button",{name:"Pausar"}));
  expect(api.removeChannel).toHaveBeenCalledTimes(1);
});

it("orienta a usar o atalho correto da Filial 2 sem iniciar uma impressão", async () => {
  api.rpc.mockResolvedValue({ data: [] });
  render(<QueryClientProvider client={new QueryClient()}><FilaEtiquetas estacao filial="2" /></QueryClientProvider>);
  fireEvent.click(await screen.findByText("Como imprimir sem clicar no PC?"));
  expect(screen.getByText(/Elgin-Filial2\.cmd/)).toBeVisible();
  expect(screen.queryByText(/Elgin-Matriz\.cmd/)).toBeNull();
  expect(screen.getByRole("button", { name: "Receber do celular" })).toBeVisible();
});
