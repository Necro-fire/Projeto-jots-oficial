import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import PDV from "./PDV";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@/test/dom";
import { savePdvSession } from "@/lib/pdvSession";

const mocks = vi.hoisted(() => ({
  touch: false,
  createVenda: vi.fn(),
  descontos: [] as object[],
  produtos: [] as unknown[],
  clientes: [{ id: "c1", store_name: "Ótica Teste" }],
  toast: { error: vi.fn(), info: vi.fn(), success: vi.fn() },
}));

vi.mock("@/components/pdv/ProdutoTouch", async (original) => ({
  ...await original<typeof import("@/components/pdv/ProdutoTouch")>(),
  useCatalogoTouch: () => mocks.touch,
}));
vi.mock("sonner", () => ({ toast: mocks.toast }));
vi.mock("react-router-dom", () => {
  const location = { pathname: "/pdv", state: null };
  const navigate = () => {};
  return { useLocation: () => location, useNavigate: () => navigate };
});
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "u" }, profile: { nome: "Vendedor" }, hasPermission: () => true }),
}));
vi.mock("@/contexts/FilialContext", () => {
  const setSelectedFilial = () => {};
  return { useFilial: () => ({ selectedFilial: "1", setSelectedFilial }) };
});
vi.mock("@/components/FilialSelector", () => ({ FilialSelector: () => null }));
vi.mock("@/hooks/useSupabaseData", () => ({
  useProducts: () => ({ data: mocks.produtos }),
  useClients: () => ({ data: mocks.clientes }),
  createVenda: mocks.createVenda,
}));
vi.mock("@/hooks/useDescontosAtacado", () => ({ useDescontosAtacado: () => ({ data: mocks.descontos.map(d=>({filial_id:"1",...d})) }) }));
vi.mock("@/hooks/useCaixa", () => ({ useCaixaAberto: () => ({ caixa: { id: "cx" }, loading: false }) }));
vi.mock("@/hooks/useConsignados", () => ({ createConsignado: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/lib/cupomFiscalUtils", () => ({ buildCupomFromVendaId: async () => null }));
vi.mock("@/components/CupomFiscalDialog", () => ({ CupomFiscalDialog: () => null }));

const estojo = {
  id: "e1", referencia: "ESTOJO", model: "ESTOJO COURO", retail_price: 10, stock: 20, status: "active",
  filial_id: "1", is_acessorio: true, categoria_acessorio: "Estojos", personalizado: true, acrescimo_personalizado: 2,
};
const flanela = {
  ...estojo, id: "f1", referencia: "FLANELA", model: "FLANELA", retail_price: 5, categoria_acessorio: "Flanelas",
  personalizado: false, acrescimo_personalizado: 0,
};

beforeAll(() => {
  vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
beforeEach(() => {
  mocks.touch = false;
  window.sessionStorage.clear();
  mocks.produtos = [estojo, flanela];
  mocks.descontos = [];
  mocks.createVenda.mockReset().mockResolvedValue({ id: "v1", sale_code: "V-1" });
  Object.values(mocks.toast).forEach((f) => f.mockReset());
});
afterEach(cleanup);

const assentar = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });
/** Abre o PDV com a sacola guardada: cliente e Pix já escolhidos. */
async function abrir(productIds = ["e1", "e1", "e1", "f1"]) {
  savePdvSession({ filial: "1", productIds, selectedClient: "c1", paymentMethod: "pix", consignacaoMode: false });
  render(<PDV />);
  await assentar();
}
const campos = () => Array.from(document.querySelectorAll<HTMLInputElement>('input[aria-label^="Quantidade personalizada"]'));
const campo = () => campos()[0];
const informar = async (valor: string) => { fireEvent.change(campo(), { target: { value: valor } }); await assentar(); };
const clicar = async (alvo: Element) => { fireEvent.click(alvo); await assentar(); };
/** A lixeira da primeira linha da sacola (o estojo). */
const lixeira = () => document.querySelector(".lucide-trash2, .lucide-trash-2")!.closest("button")!;
const texto = () => document.body.textContent ?? "";
async function finalizar() {
  fireEvent.click(screen.getByRole("button", { name: "Finalizar (F2)" }));
  await waitFor(() => expect(mocks.createVenda).toHaveBeenCalledTimes(1));
  const [itens, , , , , , , total] = mocks.createVenda.mock.calls[0];
  return { itens: itens as { produto_id: string; quantity: number; unit_price: number; personalizado: boolean }[], total };
}
/** Itens do estojo enviados ao banco, comuns primeiro. */
const doEstojo = (itens: Awaited<ReturnType<typeof finalizar>>["itens"]) =>
  itens
    .filter((i) => i.produto_id === "e1")
    .map(({ quantity, unit_price, personalizado }) => ({ quantity, unit_price, personalizado }))
    .sort((a, b) => Number(a.personalizado) - Number(b.personalizado));
const cinco = ["e1", "e1", "e1", "e1", "e1"];

describe("personalização no PDV", () => {
  it("oferece a opção só no produto personalizável, zerada, sem cobrar", async () => {
    await abrir();
    expect(campos()).toHaveLength(1);
    expect(campo().value).toBe("");
    const { itens, total } = await finalizar();
    expect(doEstojo(itens)).toEqual([{ quantity: 3, unit_price: 10, personalizado: false }]);
    expect(total).toBe(35);
  });

  it("vende parte comum e parte personalizada do mesmo produto", async () => {
    await abrir([...cinco, "f1"]);
    await informar("3");
    expect(texto()).toContain("2 comuns × R$ 10,00");
    expect(texto()).toContain("3 personalizados × R$ 12,00");
    expect(texto()).toContain("Personalização: + R$ 2,00/un.");
    expect(texto()).toContain("R$ 61,00");
    const { itens, total } = await finalizar();
    expect(doEstojo(itens)).toEqual([
      { quantity: 2, unit_price: 10, personalizado: false },
      { quantity: 3, unit_price: 12, personalizado: true },
    ]);
    expect(itens.filter((i) => i.produto_id === "f1")).toHaveLength(1);
    expect(total).toBe(61);
  });

  it("Todos personaliza todas as unidades", async () => {
    await abrir(cinco);
    await clicar(screen.getByRole("button", { name: "Todos" }));
    expect(campo().value).toBe("5");
    const { itens, total } = await finalizar();
    expect(doEstojo(itens)).toEqual([{ quantity: 5, unit_price: 12, personalizado: true }]);
    expect(total).toBe(60);
  });

  it("o atacado conta comuns e personalizados juntos e incide sobre cada preço", async () => {
    mocks.descontos = [{
      id: "r1", status: "active", tipo_desconto: "produto", produto_id: "e1", categoria: "",
      tipo_valor: "percentual", valor_desconto: 10, quantidade_minima: 5,
    }];
    await abrir(cinco);
    await informar("3");
    expect(texto()).toContain("2 comuns × R$ 9,00");
    expect(texto()).toContain("3 personalizados × R$ 10,80");
    expect(texto()).toContain("(antes do desconto)");
    const { itens, total } = await finalizar();
    expect(doEstojo(itens)).toEqual([
      { quantity: 2, unit_price: 9, personalizado: false },
      { quantity: 3, unit_price: 10.8, personalizado: true },
    ]);
    expect(total).toBeCloseTo(50.4, 2);
  });

  it("não passa da quantidade da sacola, ignora letras e aceita apagar", async () => {
    await abrir(cinco);
    await informar("40");
    expect(campo().value).toBe("5");
    await informar("2a");
    expect(campo().value).toBe("2");
    await informar("");
    expect(campo().value).toBe("");
    const { total } = await finalizar();
    expect(total).toBe(50);
  });

  it("a lixeira tira primeiro uma comum; depois reduz as personalizadas", async () => {
    await abrir(["e1", "e1", "e1"]);
    await informar("2");
    await clicar(lixeira());
    expect(campo().value).toBe("2");
    await clicar(lixeira());
    expect(campo().value).toBe("1");
    const { itens, total } = await finalizar();
    expect(doEstojo(itens)).toEqual([{ quantity: 1, unit_price: 12, personalizado: true }]);
    expect(total).toBe(12);
  });

  it("a quantidade personalizada continua ao sair do PDV e voltar", async () => {
    await abrir(cinco);
    await informar("3");
    cleanup();
    render(<PDV />);
    await assentar();
    expect(campo().value).toBe("3");
    expect(texto()).toContain("R$ 56,00");
  });

  describe("descontos na ordem escolhida", () => {
    const regraDoEstojo = (id: string, tipo_valor: string, valor_desconto: number) => ({
      id, tipo_valor, valor_desconto, status: "active", tipo_desconto: "produto", produto_id: "e1",
      categoria: "", quantidade_minima: 1,
    });
    beforeEach(() => {
      mocks.descontos = [
        regraDoEstojo("p10", "percentual", 10), regraDoEstojo("f5", "fixo", 5), regraDoEstojo("p20", "percentual", 20),
      ];
    });

    const caixa = (id: string) => document.getElementById(`desconto-${id}`)!;
    const marcarNaOrdem = async (...ids: string[]) => { for (const id of ids) await clicar(caixa(id)); };
    /** Número mostrado ao lado de cada opção ("" quando desmarcada). */
    const posicao = (id: string) =>
      caixa(id).closest("label.rounded-lg")!.querySelector('[aria-label^="Aplicado em"]')?.textContent ?? "";
    const posicoes = () => ["p10", "f5", "p20"].map(posicao);
    const aplicar = () => clicar(screen.getByRole("button", { name: /^Aplicar/ }));
    const alterar = () => clicar(screen.getByRole("button", { name: "Alterar descontos" }));

    it("numera na ordem dos cliques e calcula nessa ordem", async () => {
      await abrir(["e1"]);
      await marcarNaOrdem("f5", "p10", "p20");
      expect(posicoes()).toEqual(["2º", "1º", "3º"]);
      expect(texto()).toContain("-R$ 5.00  →  -10%  →  -20%");
      await aplicar();
      expect(texto()).toContain("Atacado -R$5,00 + -10% + -20%");
      const { itens, total } = await finalizar();
      expect(itens[0]).toMatchObject({ unit_price: 3.6, regras: ["f5", "p10", "p20"] }); // 10 -> 5 -> 4,50 -> 3,60
      expect(total).toBeCloseTo(3.6, 2);
    });

    it("outra ordem dá outro preço", async () => {
      await abrir(["e1"]);
      await marcarNaOrdem("p10", "f5", "p20");
      await aplicar();
      const { itens } = await finalizar();
      expect(itens[0]).toMatchObject({ unit_price: 3.2, regras: ["p10", "f5", "p20"] }); // 10 -> 9 -> 4 -> 3,20
    });

    it("desmarcar renumera os demais e marcar de novo vai para o fim", async () => {
      await abrir(["e1"]);
      await marcarNaOrdem("p10", "f5", "p20");
      await marcarNaOrdem("p10");
      expect(posicoes()).toEqual(["", "1º", "2º"]);
      await marcarNaOrdem("p10");
      expect(posicoes()).toEqual(["3º", "1º", "2º"]);
    });

    it("Alterar descontos reabre com a ordem atual e permite trocá-la", async () => {
      await abrir(["e1"]);
      await marcarNaOrdem("p10", "f5");
      await aplicar();
      await alterar();
      expect(posicoes()).toEqual(["1º", "2º", ""]);
      await marcarNaOrdem("p10", "p10"); // tira e coloca de novo: vira o 2º
      expect(posicoes()).toEqual(["2º", "1º", ""]);
      await aplicar();
      const { itens } = await finalizar();
      expect(itens[0]).toMatchObject({ unit_price: 4.5, regras: ["f5", "p10"] });
    });

    it("Sem desconto retira o que estava aplicado", async () => {
      await abrir(["e1"]);
      await marcarNaOrdem("p10");
      await aplicar();
      await alterar();
      await clicar(screen.getByRole("button", { name: "Sem desconto" }));
      const { itens, total } = await finalizar();
      expect(itens[0].unit_price).toBe(10);
      expect((itens[0] as { regras?: string[] }).regras).toBeUndefined();
      expect(total).toBe(10);
    });

    it("a ordem vale também sobre o preço personalizado", async () => {
      await abrir(["e1", "e1"]);
      await marcarNaOrdem("f5", "p10");
      await aplicar();
      await informar("1");
      const { itens } = await finalizar();
      expect(doEstojo(itens)).toEqual([
        { quantity: 1, unit_price: 4.5, personalizado: false }, // (10 - 5) -10%
        { quantity: 1, unit_price: 6.3, personalizado: true }, // (12 - 5) -10%
      ]);
    });
  });

  it("quem sai da sacola é esquecido", async () => {
    await abrir(["e1"]);
    await informar("1");
    await clicar(screen.getByRole("button", { name: "Cancelar" }));
    expect(texto()).toContain("0 itens");
    expect(JSON.parse(window.sessionStorage.getItem("jots:pdv-session:v1")!).personalizados).toEqual({});

    await clicar(screen.getAllByText("ESTOJO COURO").find((el) => el.tagName === "H3")!.closest("button")!); // adiciona de novo pelo cartão
    expect(texto()).toContain("1 item");
    expect(campos().every((c) => c.value === "")).toBe(true);
    const { itens, total } = await finalizar();
    expect(doEstojo(itens)).toEqual([{ quantity: 1, unit_price: 10, personalizado: false }]);
    expect(total).toBe(10);
  });
});

describe("seleção pelo toque no PDV", () => {
  beforeEach(() => {
    mocks.touch = true;
    const base = { ...flanela, model:"BS91010", referencia:"BS91010", image_url:"/armacoes/1.jpeg" };
    mocks.produtos = [
      { ...base, id:"a", classificacao:"C5", stock:3, barcode:"100000293" },
      { ...base, id:"b", classificacao:"C7", stock:1, barcode:"100000294" },
    ];
  });
  const botao = (name: string | RegExp) => screen.getByRole("button",{name}) as HTMLButtonElement;
  const peca = () => botao(/^(Selecionar|Remover) BS91010 · C5/);
  const saldo = () => botao(/BS91010 · C5, \d+ em estoque/);
  it("marca, soma pelo saldo até o limite e retira todas as unidades da mesma cor", async () => {
    await abrir([]);
    expect(peca().getAttribute("aria-pressed")).toBe("false");
    await clicar(peca());
    expect(peca().getAttribute("aria-pressed")).toBe("true");
    expect(saldo().textContent).toContain("2 un.");
    await clicar(saldo());
    expect(botao("Sacola (2)")).toBeTruthy();
    expect(saldo().textContent).toContain("1 un.");
    await clicar(saldo());
    expect(botao("Sacola (3)")).toBeTruthy();
    expect(saldo().disabled).toBe(true);
    expect(saldo().textContent).toContain("0 un.");
    await clicar(saldo());
    expect(botao("Sacola (3)")).toBeTruthy();
    await clicar(peca());
    expect(botao("Sacola (0)")).toBeTruthy();
    expect(saldo().textContent).toContain("3 un.");
    expect(peca().getAttribute("aria-pressed")).toBe("false");
    expect(mocks.createVenda).not.toHaveBeenCalled();
  });
  it("mantém a última peça visível e não altera outra cor do mesmo modelo", async () => {
    await abrir(["a","a","b"]);
    expect(botao(/Remover BS91010 · C7 da sacola, 1 unidade/)).toBeTruthy();
    await clicar(peca());
    expect(botao("Sacola (1)")).toBeTruthy();
    const {itens,total}=await finalizar();
    expect(itens).toHaveLength(1);
    expect(itens[0].produto_id).toBe("b");
    expect(total).toBe(5);
  });
  it("restaura o destaque ao voltar ao PDV e continua somando com o leitor", async () => {
    await abrir([]);
    await clicar(saldo());
    cleanup();
    render(<PDV/>);
    await assentar();
    expect(peca().getAttribute("aria-pressed")).toBe("true");
    const busca = document.querySelector('input[aria-label="Buscar armação"]')!;
    for(let i=0;i<3;i++) fireEvent.change(busca, {target:{value:"100000293"}});
    expect(botao("Sacola (3)")).toBeTruthy();
    expect(mocks.toast.success).toHaveBeenCalledTimes(2);
    expect(mocks.toast.error).toHaveBeenCalledTimes(1);
  });
  it("ignora o clique após arrastar ou cancelar o toque e aceita o toque seguinte", async () => {
    await abrir([]);
    const pointer = (el:Element,type:string,y:number) => {
      const e=Object.assign(new MouseEvent(type,{bubbles:true,clientX:50,clientY:y}),{isPrimary:true,pointerId:1});
      act(()=>{el.dispatchEvent(e);});
    };
    const tap = (el:Element) => act(()=>{el.dispatchEvent(new MouseEvent("click",{bubbles:true,detail:1,cancelable:true}));});
    pointer(peca(),"pointerdown",55);
    pointer(peca(),"pointermove",78);
    pointer(peca(),"pointerup",55);
    tap(peca());
    expect(botao("Sacola (0)")).toBeTruthy();
    pointer(peca(),"pointerdown",55);
    pointer(peca(),"pointerup",56);
    tap(peca());
    expect(botao("Sacola (1)")).toBeTruthy();
    pointer(saldo(),"pointerdown",55);
    pointer(saldo(),"pointercancel",56);
    tap(saldo());
    expect(botao("Sacola (1)")).toBeTruthy();
  });
  it("amplia a foto sem incluir ou retirar produtos", async () => {
    await abrir(["a"]);
    await clicar(botao("Ampliar foto de BS91010 · C5"));
    expect(document.querySelector('[role="dialog"]')).toBeTruthy();
    expect(botao("Sacola (1)")).toBeTruthy();
  });
});

describe("atacado por loja", () => {
  beforeEach(() => {
    const regra = { id: "loja", status: "active", tipo_desconto: "todas_armacoes", tipo_valor: "fixo", valor_desconto: 10, quantidade_minima: 5 };
    mocks.descontos = [regra, { ...regra, id: "outra", filial_id: "2", quantidade_minima: 1 }];
    mocks.produtos.push(...[48, 48, 48, 38, 80].map((retail_price, i) => ({
      id: "p" + i, referencia: "REF" + i, model: "Modelo " + i, retail_price,
      stock: 1, status: "active", filial_id: "1", is_acessorio: false,
    })));
  });
  it("desconta R$ 10 em cada armação de linhas diferentes ao atingir cinco", async () => {
    await abrir(["p0", "p1", "p2", "p3", "p4"]);
    expect(texto()).toContain("Atacado aplicado");
    const { total, itens } = await finalizar();
    expect(total).toBe(212);
    expect(itens.map(i => i.unit_price).sort()).toEqual([28, 38, 38, 38, 70]);
  });
  it("quatro armações e um acessório não atingem a meta e ignoram a regra da outra loja", async () => {
    await abrir(["p0", "p1", "p2", "p3", "f1"]);
    expect((await finalizar()).total).toBe(187);
  });
});
