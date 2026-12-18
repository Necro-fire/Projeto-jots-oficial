import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ProductFormDialog } from "@/components/ProductFormDialog";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@/test/dom";

type Resposta = { data: unknown[] | null; error: { message: string } | null };
type Filtro = [string, string, unknown];

const mocks = vi.hoisted(() => ({
  consultar: vi.fn(),
  rpc: vi.fn(),
  toast: { error: vi.fn(), info: vi.fn(), success: vi.fn() },
  filial: { selectedFilial: "all" },
  permissoes: { editar: true },
}));

vi.mock("sonner", () => ({ toast: mocks.toast }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ hasPermission: (_m: string, acao: string) => acao !== "edit" || mocks.permissoes.editar }),
}));
vi.mock("@/contexts/FilialContext", () => ({
  useFilial: () => ({
    selectedFilial: mocks.filial.selectedFilial,
    filiais: [{ id: "1", name: "Matriz" }, { id: "2", name: "Centro" }],
  }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: mocks.rpc,
    from: () => {
      const filtros: Filtro[] = [];
      const consulta: Record<string, unknown> = {};
      for (const nome of ["select", "eq", "neq", "ilike", "limit"]) {
        consulta[nome] = (coluna: string, valor: unknown) => {
          filtros.push([nome, coluna, valor]);
          return consulta;
        };
      }
      consulta.order = () => mocks.consultar(filtros); // consulta da armação já cadastrada
      consulta.maybeSingle = async () => ({ data: null, error: null }); // verificação de duplicado
      return consulta;
    },
  },
}));

const armacao = (extra: Record<string, unknown> = {}) => ({
  id: "p1", code: "000001", referencia: "ISA2387", classificacao: "C1", barcode: "7890001",
  model: "ISA2387", category: "Solar", cor_armacao: "Preto", cor_haste: "Dourado", lens_size: 52,
  bridge_size: 18, temple_size: 140, retail_price: 120, custo: 40, description: "DO SISTEMA", ncm: "90031100",
  stock: 5, image_url: "https://exemplo.test/a.jpg", filial_id: "1", is_acessorio: false, status: "active",
  ...extra,
});
const achou = (...linhas: unknown[]): Resposta => ({ data: linhas, error: null });

/** Banco falso que respeita o filtro de filial. */
const noBanco = (...linhas: ReturnType<typeof armacao>[]) =>
  mocks.consultar.mockImplementation(async (filtros: Filtro[]) => {
    const codigo = filtros.find((f) => f[0] === "ilike")![2];
    const filial = filtros.find((f) => f[1] === "filial_id")?.[2];
    return achou(...linhas.filter((l) => l.referencia === codigo && (!filial || l.filial_id === filial)));
  });

beforeAll(() => {
  // APIs que o jsdom não tem e o Select do Radix usa.
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
});

beforeEach(() => {
  mocks.filial.selectedFilial = "all";
  mocks.permissoes.editar = true;
  mocks.consultar.mockReset();
  noBanco(armacao());
  mocks.rpc.mockReset().mockResolvedValue({ data: [{ id: "novo", filial_id: "1", barcode: "999" }], error: null });
  Object.values(mocks.toast).forEach((f) => f.mockReset());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

type Props = Partial<Parameters<typeof ProductFormDialog>[0]>;
const abrirCadastro = (props: Props = {}) => {
  const onOpenChange = vi.fn();
  const onSaved = vi.fn();
  render(<ProductFormDialog open onOpenChange={onOpenChange} onSaved={onSaved} {...props} />);
  return { onOpenChange, onSaved };
};

const digitar = (alvo: Element, valor: string) => fireEvent.change(alvo, { target: { value: valor } });
const enter = (alvo: Element) => fireEvent.keyDown(alvo, { key: "Enter" });
const campo = () => screen.getByLabelText("Código da peça *") as HTMLInputElement;
const preco = () => screen.getByLabelText("Preço (R$) *") as HTMLInputElement;
const detalhe = () => screen.getByLabelText("Detalhe (opcional)") as HTMLTextAreaElement;
const ao_lado = (rotulo: string, seletor: string) =>
  screen.getByText(rotulo).parentElement!.querySelector(seletor) as HTMLInputElement;
const quantidade = () =>
  (screen.queryByText("Quantidade em estoque") ?? screen.getByText("Quantidade a adicionar"))
    .parentElement!.querySelector("input")!;

async function escolher(gatilho: Element, opcao: string) {
  (gatilho as HTMLElement).focus();
  fireEvent.keyDown(gatilho, { key: "ArrowDown" });
  const item = await screen.findByRole("option", { name: opcao });
  item.focus();
  fireEvent.keyDown(item, { key: "Enter" });
  await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
}
const escolherClasse = (c: string) => escolher(ao_lado("Classificação *", '[role="combobox"]'), c);
const escolherFilial = (f: string) => escolher(ao_lado("Filial *", '[role="combobox"]'), f);

const vermelha = () => !!document.querySelector("[data-armacao-existente]");
const botao = (nome: string | RegExp) => screen.getByRole("button", { name: nome }) as HTMLButtonElement;
const clicar = (nome: string | RegExp) => fireEvent.click(botao(nome));
/** Deixa promessas e efeitos pendentes terminarem antes de afirmar que nada aconteceu. */
const assentar = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });

async function informar(codigo: string, classe = "C1") {
  if (!ao_lado("Classificação *", '[role="combobox"]').textContent?.includes(classe)) await escolherClasse(classe);
  digitar(campo(), codigo);
  enter(campo());
  await assentar();
}

async function encontrar(props: Props = {}) {
  const tela = abrirCadastro(props);
  await informar("ISA2387");
  await waitFor(() => expect(vermelha()).toBe(true));
  return tela;
}

it("na ficha nova, a linha preenche os preços sem depender da fila de etiquetas", async () => {
  mocks.rpc.mockResolvedValueOnce({ data: { Premium: 9.33, Basic: 8.22 }, error: null });
  abrirCadastro();
  await escolherFilial("Filial 2");
  await escolher(ao_lado("Classificação do Produto *", '[role="combobox"]'), "Receituário");
  clicar("Premium");
  const custo = () => screen.getByLabelText("Custo (R$)");
  expect(preco()).toHaveValue("65,00");
  await waitFor(() => expect(custo()).toHaveValue("9,33"));
  digitar(custo(), "712");
  clicar("Premium");
  expect(custo()).toHaveValue("7,12");
  digitar(custo(), "");
  expect(custo()).toHaveValue("9,33");
  clicar("Basic");
  expect(preco()).toHaveValue("48,00");
  expect(custo()).toHaveValue("8,22");
  expect(mocks.rpc.mock.calls).toEqual([["jots_custos_sugeridos", {}]]);
});

describe("cadastro de armação que já existe", () => {
  it("deixa a própria tela vermelha, sem abrir outra janela, e preenche os campos", async () => {
    await encontrar();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(screen.getByText(/Produto já cadastrado — Matriz/)).toBeTruthy();
    expect(screen.getByText("Editar Produto")).toBeTruthy();
    expect(preco().value).toContain("120");
    expect(detalhe().value).toBe("DO SISTEMA");
    expect(quantidade().value).toBe("5");
    expect(document.querySelector('img[alt="Preview"]')!.getAttribute("src")).toBe("https://exemplo.test/a.jpg");
    expect(Array.from(document.querySelectorAll("input")).some((i) => i.value === "7890001")).toBe(true);
    expect(botao("Salvar").disabled).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled(); // identificar não grava nada
  });

  it("salvar altera o produto existente, sem criar outro", async () => {
    await encontrar();
    digitar(quantidade(), "9");
    digitar(detalhe(), "CORRIGIDO");
    clicar("Salvar");
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(1));
    const [nome, args] = mocks.rpc.mock.calls[0];
    expect(nome).toBe("salvar_produto");
    expect(args._produto_id).toBe("p1");
    expect(args._quantidade).toBe(9);
    expect(args._filiais).toBeUndefined();
    expect(args._dados).toMatchObject({
      referencia: "ISA2387", description: "CORRIGIDO", filial_id: "1", image_url: "https://exemplo.test/a.jpg",
    });
  });

  it("sem permissão de editar, mostra os dados mas não deixa salvar", async () => {
    mocks.permissoes.editar = false;
    await encontrar();
    expect(botao("Salvar").disabled).toBe(true);
    expect(screen.getByText(/não tem permissão para editar/)).toBeTruthy();
  });

  it("confirma ao sair do campo e ao escolher a classificação depois do código", async () => {
    abrirCadastro();
    digitar(campo(), "ISA2387");
    enter(campo());
    expect(mocks.consultar).not.toHaveBeenCalled(); // sem classificação não consulta
    await escolherClasse("C1");
    await waitFor(() => expect(vermelha()).toBe(true));

    cleanup();
    abrirCadastro();
    await escolherClasse("C1");
    digitar(campo(), "ISA2387");
    fireEvent.blur(campo());
    await waitFor(() => expect(vermelha()).toBe(true));
  });

  it("não consulta durante a digitação nem com o campo vazio", async () => {
    abrirCadastro();
    await escolherClasse("C1");
    enter(campo());
    fireEvent.blur(campo());
    for (const parcial of ["I", "IS", "ISA", "ISA2387"]) digitar(campo(), parcial);
    await assentar();
    expect(mocks.consultar).not.toHaveBeenCalled();
    expect(vermelha()).toBe(false);
  });

  it("Enter seguido de saída do campo faz uma única consulta", async () => {
    abrirCadastro();
    await escolherClasse("C1");
    digitar(campo(), "ISA2387");
    enter(campo());
    enter(campo());
    fireEvent.blur(campo());
    await assentar();
    expect(mocks.consultar).toHaveBeenCalledTimes(1);
  });

  it("combinação inexistente não muda nada nem pergunta", async () => {
    abrirCadastro();
    digitar(detalhe(), "MINHA NOTA");
    await informar("NOVO1");
    expect(vermelha()).toBe(false);
    expect(screen.queryByRole("button", { name: "Manter os dados" })).toBeNull();
    expect(detalhe().value).toBe("MINHA NOTA");
    expect(botao("Cadastrar").disabled).toBe(false);
  });

  it("falha na consulta mostra o erro e não preenche", async () => {
    mocks.consultar.mockResolvedValue({ data: null, error: { message: "sem conexão" } });
    abrirCadastro();
    await informar("ISA2387");
    expect(mocks.toast.error).toHaveBeenCalledWith("Não foi possível consultar a armação", { description: "sem conexão" });
    expect(vermelha()).toBe(false);
    expect(preco().value).not.toContain("120");
  });

  it("resposta atrasada de um código já alterado é ignorada", async () => {
    let responder!: (r: Resposta) => void;
    mocks.consultar.mockReturnValueOnce(new Promise<Resposta>((r) => { responder = r; }));
    abrirCadastro();
    await informar("ISA2387");
    digitar(campo(), "ISA23879");
    await act(async () => responder(achou(armacao())));
    expect(vermelha()).toBe(false);
    expect(campo().value).toBe("ISA23879");
  });

  it("código alterado e ainda não confirmado não pode ser salvo sobre a peça anterior", async () => {
    await encontrar();
    digitar(campo(), "ISA23");
    expect(botao("Salvar").disabled).toBe(true);
    expect(screen.getByText(/Aperte Enter ou saia do campo/)).toBeTruthy();
  });

  it("voltar ao mesmo código não apaga o que foi editado", async () => {
    await encontrar();
    digitar(detalhe(), "EDITADO");
    digitar(campo(), "ISA238");
    digitar(campo(), "ISA2387");
    fireEvent.blur(campo());
    await assentar();
    expect(detalhe().value).toBe("EDITADO");
    expect(vermelha()).toBe(true);
  });

  it("filial vazia busca em todas, usa a primeira e não passa a restringir as próximas buscas", async () => {
    noBanco(armacao(), armacao({ id: "p2", filial_id: "2" }), armacao({ id: "p3", referencia: "SO-NA-2", filial_id: "2" }));
    await encontrar();
    expect(screen.getByText(/Produto já cadastrado — Matriz/)).toBeTruthy();
    await informar("SO-NA-2");
    await waitFor(() => expect(screen.getByText(/Produto já cadastrado — Centro/)).toBeTruthy());
  });

  it("filial escolhida ignora armação de outra filial", async () => {
    noBanco(armacao({ filial_id: "2" }));
    abrirCadastro();
    await escolherFilial("Filial 1");
    await informar("ISA2387");
    expect(vermelha()).toBe(false);
    expect(mocks.consultar.mock.calls[0][0]).toEqual(expect.arrayContaining([
      ["eq", "filial_id", "1"], ["eq", "is_acessorio", false], ["neq", "status", "inativo"],
    ]));
    await escolherFilial("Filial 2");
    await waitFor(() => expect(vermelha()).toBe(true));
  });

  it("filial fixada no sistema restringe a busca", async () => {
    mocks.filial.selectedFilial = "2";
    noBanco(armacao());
    abrirCadastro();
    await informar("ISA2387");
    expect(vermelha()).toBe(false);
  });

  it("Todas as Filiais pede para escolher qual editar e salva só a escolhida", async () => {
    noBanco(armacao(), armacao({ id: "p2", filial_id: "2", description: "DA CENTRO" }));
    abrirCadastro();
    await escolherFilial("Todas as Filiais");
    await informar("ISA2387");
    await waitFor(() => expect(vermelha()).toBe(true));
    expect(botao("Cadastrar").disabled).toBe(true);
    clicar("Editar na Centro");
    expect(detalhe().value).toBe("DA CENTRO");
    clicar("Salvar");
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(1));
    expect(mocks.rpc.mock.calls[0][1]._produto_id).toBe("p2");
  });

  it("trocar para uma combinação inexistente pergunta antes e tira o vermelho", async () => {
    await encontrar();
    await informar("NOVO1");
    expect(vermelha()).toBe(false);
    expect(screen.getByText(/peça anterior, ISA2387 \(C1\)/)).toBeTruthy();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(detalhe().value).toBe("DO SISTEMA"); // nada muda antes da resposta
    expect(botao(/^(Cadastrar|Salvar)$/).disabled).toBe(true);
  });

  it("Não manter devolve o que o usuário tinha, com o novo código", async () => {
    abrirCadastro();
    digitar(detalhe(), "MINHA NOTA");
    await informar("ISA2387");
    await informar("NOVO1");
    clicar("Não manter");
    expect(campo().value).toBe("NOVO1");
    expect(detalhe().value).toBe("MINHA NOTA");
    expect(preco().value).not.toContain("120");
    expect(quantidade().value).toBe("0");
    expect(document.querySelector('img[alt="Preview"]')).toBeNull();
    expect(ao_lado("Filial *", '[role="combobox"]').textContent).toContain("Selecione");
    expect(botao("Cadastrar").disabled).toBe(false);
  });

  it("Manter os dados cadastra um produto novo, sem herdar estoque nem o nome da peça anterior", async () => {
    noBanco(armacao({ image_url: "" }));
    abrirCadastro();
    await escolherFilial("Filial 1");
    await informar("ISA2387");
    await informar("NOVO1");
    clicar("Manter os dados");
    expect(detalhe().value).toBe("DO SISTEMA");
    expect(preco().value).toContain("120");
    expect(quantidade().value).toBe("0");
    clicar("Cadastrar");
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(1));
    const args = mocks.rpc.mock.calls[0][1];
    expect(args._produto_id).toBeUndefined();
    expect(args._filiais).toEqual(["1"]);
    expect(args._quantidade).toBe(0);
    expect(args._dados).toMatchObject({ referencia: "NOVO1", model: "NOVO1" });
  });

  it("Manter os dados aproveita a imagem como arquivo novo", async () => {
    const buscarImagem = vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(["x"], { type: "image/jpeg" }) });
    vi.stubGlobal("fetch", buscarImagem);
    await encontrar();
    await informar("NOVO1");
    clicar("Manter os dados");
    await assentar();
    expect(buscarImagem).toHaveBeenCalledWith("https://exemplo.test/a.jpg");
    expect(document.querySelector('img[alt="Preview"]')).toBeTruthy();
    expect(mocks.toast.error).not.toHaveBeenCalled();
    expect(botao("Cadastrar").disabled).toBe(false);
  });

  it("se a imagem não puder ser copiada, avisa e a remove", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await encontrar();
    await informar("NOVO1");
    clicar("Manter os dados");
    await assentar();
    expect(document.querySelector('img[alt="Preview"]')).toBeNull();
    expect(mocks.toast.error).toHaveBeenCalledWith(expect.stringContaining("Não foi possível aproveitar a imagem"));
  });

  it("na compra, soma a quantidade ao estoque, considera só a filial da compra e vincula o item", async () => {
    noBanco(armacao({ id: "p2", filial_id: "2" }), armacao({ stock: 5 }));
    const tela = await encontrar({ presetFilialId: "all", filialDaCompra: "1", presetQuantidade: 3 });
    expect(mocks.consultar.mock.calls[0][0]).toEqual(expect.arrayContaining([["eq", "filial_id", "1"]]));
    expect(quantidade().value).toBe("8");
    expect(screen.getByText(/5 em estoque \+ 3 desta compra/)).toBeTruthy();
    clicar("Salvar");
    await waitFor(() => expect(tela.onSaved).toHaveBeenCalledWith(["p1"]));
    expect(mocks.rpc.mock.calls[0][1]._quantidade).toBe(8);
  });

  it("não consulta na edição aberta pelo lápis", async () => {
    abrirCadastro({ product: armacao() as never });
    enter(campo());
    fireEvent.blur(campo());
    await assentar();
    expect(mocks.consultar).not.toHaveBeenCalled();
    expect(vermelha()).toBe(false);
  });
});
