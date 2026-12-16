import { it, expect, vi, afterEach, beforeEach } from "vitest";
import {
  render,
  screen,
  cleanup,
  waitFor,
  fireEvent,
} from "@testing-library/react";
import { Leitor } from "./Leitor";
import type { DbProduct } from "@/hooks/useSupabaseData";
import { barras, iniciarOCR, realcar } from "@/lib/optica";
vi.mock("@/lib/optica", () => ({
  realcar: vi.fn(),
  quadro: vi.fn(),
  barras: vi.fn(async () => ["123"]),
  iniciarOCR: vi.fn(),
}));
const stop = vi.fn();
const props = {
  produtos: [
    {
      id: "p",
      model: "TEST",
      status: "active",
      stock: 1,
      barcode: "123",
    } as DbProduct,
  ],
  adicionar: vi.fn(),
  fechar: vi.fn(),
  desfazer: vi.fn(),
  quantidades: new Map<string, number>(),
};
const getUserMedia = vi.fn();
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia },
  });
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(4);
  getUserMedia.mockResolvedValue({ getTracks: () => [{ stop }] });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});
it("oferece foto se o acesso for negado", async () => {
  getUserMedia.mockRejectedValueOnce(new Error("denied"));
  render(<Leitor {...props} />);
  expect(await screen.findByText(/Câmera indisponível/)).toBeTruthy();
  expect(screen.getByText("Foto")).toBeTruthy();
});
it("lê uma única vez, fecha a câmera e respeita o limite", async () => {
  const r = render(<Leitor {...props} />);
  await waitFor(() => expect(barras).toHaveBeenCalledTimes(3), {
    timeout: 1800,
  });
  expect(props.adicionar).toHaveBeenCalledTimes(1);
  r.rerender(<Leitor {...props} quantidades={new Map([["p", 1]])} />);
  fireEvent.click(screen.getByText("+1 unidade"));
  expect(props.adicionar).toHaveBeenCalledTimes(1);
  r.unmount();
  expect(stop).toHaveBeenCalled();
});

it("aguarda a escolha de cor na lente e não lê a etiqueta ao fundo", async () => {
  const recognize = vi.fn(async () => ({
    data: { text: "TEST 53-17-140", confidence: 99 },
  }));
  vi.mocked(iniciarOCR).mockResolvedValue({
    recognize,
    terminate: vi.fn(),
  } as unknown as Awaited<ReturnType<typeof iniciarOCR>>);
  const produtos = ["C1", "C2"].map((c) => ({
    ...props.produtos[0],
    id: c,
    classificacao: c,
    lens_size: 53,
    bridge_size: 17,
    temple_size: 140,
  }));
  render(<Leitor {...props} produtos={produtos} />);
  fireEvent.click(screen.getByText("Lente"));
  const escolhas = await screen.findAllByRole(
    "button",
    {name:/Adicionar TEST/},
    { timeout: 3000 },
  );
  expect(escolhas).toHaveLength(2);
  expect(barras).not.toHaveBeenCalled();
  expect(props.adicionar).not.toHaveBeenCalled();
  fireEvent.click(escolhas[1]);
  expect(props.adicionar).toHaveBeenCalledWith(produtos[1]);
});
it("mostra o texto lido e pede confirmação até em haste completa no ensaio", async()=>{
  vi.mocked(iniciarOCR).mockResolvedValue({
    recognize:vi.fn(async()=>({data:{text:"TEST 53-17-140 C2",confidence:99}})),
    terminate:vi.fn(),
  } as unknown as Awaited<ReturnType<typeof iniciarOCR>>);
  const produtos=["C1","C2"].map(c=>({...props.produtos[0],id:c,classificacao:c,lens_size:53,bridge_size:17,temple_size:140}));
  render(<Leitor {...props} produtos={produtos}/>);
  fireEvent.click(screen.getByText("Haste"));
  const btn=await screen.findByText(/Adicionar/,{}, {timeout:3000});
  expect(screen.getByText("TEST · C2 · 53□17-140")).toBeTruthy();
  expect(props.adicionar).not.toHaveBeenCalled();
  fireEvent.click(btn);
  expect(props.adicionar).toHaveBeenCalledWith(produtos[1]);
});

import { catalogoEnsaio } from "@/test/dados/catalogoEnsaio";
it("pausa na cor fora do ensaio e não oferece outra peça", async () => {
  const recognize = vi.fn(async () => ({data:{text:"59515 53018-143 C3",confidence:98}}));
  vi.mocked(iniciarOCR).mockResolvedValue({recognize, terminate:vi.fn()} as unknown as Awaited<ReturnType<typeof iniciarOCR>>);
  render(<Leitor {...props} produtos={catalogoEnsaio}/>);
  fireEvent.click(screen.getByText("Haste"));
  const continuar = await screen.findByText("Continuar leitura", {}, {timeout:3000});
  expect(screen.getByText("59515 · C3 · 53□18-143")).toBeTruthy();
  expect(screen.queryByText(/Adicionar/)).toBeNull();
  expect(recognize).toHaveBeenCalledTimes(2);
  recognize.mockResolvedValue({data:{text:"59515 53018-143 C-2",confidence:98}});
  fireEvent.click(continuar);
  expect(await screen.findByText(/Adicionar C2/, {}, {timeout:3000})).toBeTruthy();
  expect(props.adicionar).not.toHaveBeenCalled();
});
it("recupera um reflexo e ainda exige dois quadros mais o toque", async () => {
  const outro = document.createElement("canvas");
  const recognize = vi.fn(async (c:HTMLCanvasElement) => ({
    data:{text:c===outro ? "BS91010 C1 53021-144" : "BS91010 C1 53021-7144",confidence:80}
  }));
  vi.mocked(realcar).mockImplementation((...args) => args[4] ? outro : document.createElement("canvas"));
  vi.mocked(iniciarOCR).mockResolvedValue({recognize, terminate:vi.fn()} as unknown as Awaited<ReturnType<typeof iniciarOCR>>);
  render(<Leitor {...props} produtos={catalogoEnsaio}/>);
  fireEvent.click(screen.getByText("Haste"));
  const btn = await screen.findByText(/Adicionar C1/, {}, {timeout:3000});
  expect(recognize).toHaveBeenCalledTimes(4);
  expect(props.adicionar).not.toHaveBeenCalled();
  fireEvent.click(btn);
  expect(props.adicionar).toHaveBeenCalledWith(expect.objectContaining({model:"BS91010",classificacao:"C1"}));
  vi.mocked(realcar).mockReset();
});

function lenteEnsaio(texto: string, qtd: Map<string, number>, auto=false) {
  vi.mocked(barras).mockResolvedValue([]);
  const recognize = vi.fn(async () => ({data:{text:texto,confidence:99}}));
  vi.mocked(iniciarOCR).mockResolvedValue({recognize,terminate:vi.fn()} as unknown as Awaited<ReturnType<typeof iniciarOCR>>);
  render(<Leitor {...props} quantidades={qtd} produtos={catalogoEnsaio}/>);
  if (!auto) fireEvent.click(screen.getByText("Lente"));
  return recognize;
}
it("abre as cores da lente, oculta a esgotada e adiciona uma única vez", async () => {
  const esgotada = catalogoEnsaio.find(p=>p.model==="BS91010" && p.classificacao==="C3")!;
  const recognize=lenteEnsaio("BS91010 53021-144",new Map([[esgotada.id,3]]));
  const tela=await screen.findByRole("region",{name:"BS91010"},{timeout:3000});
  expect(tela).toBeTruthy();
  expect(screen.getAllByRole("button",{name:/Adicionar BS91010/}).map(b=>b.getAttribute("aria-label"))).toEqual(
    ["C1","C2","C5","C7"].map(c=>"Adicionar BS91010 "+c));
  expect(props.adicionar).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button",{name:"Adicionar BS91010 C2"}));
  expect(props.adicionar).toHaveBeenCalledWith(expect.objectContaining({model:"BS91010",classificacao:"C2"}));
  await waitFor(()=>expect(recognize.mock.calls.length).toBeGreaterThanOrEqual(4),{timeout:2500});
  expect(screen.queryByRole("region")).toBeNull();
  expect(props.adicionar).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText("Ler BS91010 de novo"));
  expect(await screen.findByRole("region",{name:"BS91010"},{timeout:3000})).toBeTruthy();
  fireEvent.click(screen.getByText("Cancelar e voltar à câmera"));
  expect(props.adicionar).toHaveBeenCalledTimes(1);
});
it("exige escolha mesmo se a lente parecer trazer um C e só restar uma cor",async()=>{
  const esgotada = catalogoEnsaio.find(p=>p.model==="MY4246" && p.classificacao==="C1")!;
  lenteEnsaio("MY4246 53017-140 C1",new Map([[esgotada.id,3]]));
  expect(await screen.findByRole("button",{name:"Adicionar MY4246 C2"},{timeout:3000})).toBeTruthy();
  expect(props.adicionar).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button",{name:"Voltar sem adicionar"}));
  expect(screen.queryByRole("region")).toBeNull();
  expect(props.adicionar).not.toHaveBeenCalled();
});
it("avisa quando todas as cores já estão na sacola",async()=>{
  const qtd = new Map(catalogoEnsaio.filter(p=>p.model==="MY4258").map(p=>[p.id,3]));
  lenteEnsaio("MY4258 54016-140",qtd);
  expect(await screen.findByText(/Nenhuma cor disponível/,{},{timeout:3000})).toBeTruthy();
  expect(screen.queryByRole("button",{name:/Adicionar/})).toBeNull();
  expect(props.adicionar).not.toHaveBeenCalled();
});
it("em Auto abre escolha se a cor não foi lida",async()=>{
  lenteEnsaio("VS-36077 52017-145",new Map(),true);
  expect(await screen.findByRole("button",{name:"Adicionar VS-36077 C3"},{timeout:3000})).toBeTruthy();
  expect(screen.getByRole("button",{name:"Adicionar VS-36077 C4"})).toBeTruthy();
  expect(props.adicionar).not.toHaveBeenCalled();
});

it.each([true, false])("libera outra BS91010 quando a primeira sai da faixa (Auto=%s)", async auto => {
  const texto = "BS 91010 53021-144";
  const recognize = lenteEnsaio(texto, new Map(), auto);
  const cor = (c:string) => screen.findByRole("button", {name:"Adicionar BS91010 "+c}, {timeout:3500});
  const primeira = await cor("C7");
  let linha = "";
  recognize.mockImplementation(async () => ({data:{text:linha, confidence:90}}));
  fireEvent.click(primeira);
  expect(screen.getByText("Ler BS91010 de novo")).toBeTruthy();
  await waitFor(()=>expect(screen.queryByText("Ler BS91010 de novo")).toBeNull(),{timeout:3000});
  linha = texto;
  const segunda = await cor("C1");
  expect(props.adicionar).toHaveBeenCalledTimes(1);
  fireEvent.click(segunda);
  expect(props.adicionar.mock.calls.map(([p])=>p.classificacao)).toEqual(["C7","C1"]);
});
it("endireita a segunda leitura sem cor sem aceitar a medida 7144", async () => {
  const outro = document.createElement("canvas");
  const recognize = vi.fn(async (c:HTMLCanvasElement) => ({
    data:{text:c===outro ? "BS 91010 53021-144" : "BS 91010 53021-7144",confidence:86}
  }));
  vi.mocked(realcar).mockImplementation((...args) => args[4] ? outro : document.createElement("canvas"));
  vi.mocked(barras).mockResolvedValue([]);
  vi.mocked(iniciarOCR).mockResolvedValue({recognize, terminate:vi.fn()} as unknown as Awaited<ReturnType<typeof iniciarOCR>>);
  render(<Leitor {...props} produtos={catalogoEnsaio}/>);
  expect(await screen.findByRole("region",{name:"BS91010"},{timeout:3000})).toBeTruthy();
  expect(recognize).toHaveBeenCalledTimes(4);
  expect(screen.getAllByRole("button",{name:/Adicionar BS91010/})).toHaveLength(5);
  expect(props.adicionar).not.toHaveBeenCalled();
  vi.mocked(realcar).mockReset();
});

it("mostra a filial da etiqueta completa e aguarda a troca antes de adicionar uma única vez", async () => {
  const codigo = "100005496";
  const produto = {...props.produtos[0], model:"LH78016", classificacao:"C1", barcode:codigo, filial_id:"2"};
  const loja = {id:"2", name:"Teresina"} as const;
  const trocarFilial = vi.fn();
  vi.mocked(barras).mockResolvedValue([codigo]);
  try {
    const tela = render(<Leitor {...props} filial="Matriz · São Luís" localizar={c=>c===codigo ? loja : undefined} trocarFilial={trocarFilial}/>);
    const trocar = await screen.findByRole("button", {name:"Usar PDV de Teresina"});
    expect(screen.getByText(codigo)).toBeTruthy();
    expect(props.adicionar).not.toHaveBeenCalled();
    expect(trocarFilial).not.toHaveBeenCalled();
    fireEvent.click(trocar);
    expect(trocarFilial).toHaveBeenCalledWith(loja);
    tela.rerender(<Leitor {...props} filial={loja.name} produtos={[produto]} />);
    await waitFor(()=>expect(props.adicionar).toHaveBeenCalledWith(produto));
    await screen.findByText(/Peça já lida/);
    expect(props.adicionar).toHaveBeenCalledTimes(1);
  } finally { vi.mocked(barras).mockResolvedValue(["123"]); }
});

it("aguarda o estoque e não oferece troca sem permissão", async () => {
  vi.mocked(barras).mockResolvedValue(["100005496"]);
  try {
    const tela = render(<Leitor {...props} carregando filial="Matriz · São Luís" />);
    expect(screen.getByText("Carregando estoque…")).toBeTruthy();
    tela.rerender(<Leitor {...props} filial="Matriz · São Luís" />);
    fireEvent.click(screen.getByText("Etiqueta"));
    await screen.findByText(/Código não encontrado nesta filial/);
    expect(screen.getByText("100005496")).toBeTruthy();
    expect(screen.queryByText(/Usar PDV de/)).toBeNull();
    expect(props.adicionar).not.toHaveBeenCalled();
  } finally { vi.mocked(barras).mockResolvedValue(["123"]); }
});
