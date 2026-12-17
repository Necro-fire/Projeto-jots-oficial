import { serie, lider } from "./GraficoVendas";
import { expect, it, vi } from "vitest";
import { grupo, ratear, resumir, recomprar, perfil, janelas, type Base, type Produto } from "./calculos";
import { paginar } from "./consulta";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
const agora = new Date(2026, 11, 15, 18);
const range = { from: agora, to: agora };
const base = (): Base => ({
  vendas: [
    {
      id: "v",
      filial_id: "2",
      status: "concluida",
      origin: "stock",
      total: 100.01,
      created_at: agora.toISOString(),
      payment_method: "Pix",
    },
  ],
  itens: [
    { id: "i", venda_id: "v", produto_id: "p", quantity: 2, total: 80, status: "active" },
    { id: "j", venda_id: "v", produto_id: "a", quantity: 5, total: 20, status: "active" },
  ],
  produtos: [
    {
      id: "p",
      referencia: "P",
      classificacao: "C4",
      category: "Receituário",
      estilo: "Parafusada",
      formato_olho: "Gatinho",
      linha_venda: "Gold",
      lens_size: 54,
    },
    { id: "a", is_acessorio: true, model: "Estojo" },
  ] as Produto[],
  saldos: [
    { id: "s", produto_id: "p", filial_id: "2", quantidade: 0 },
    { id: "t", produto_id: "a", filial_id: "2", quantidade: 9 },
  ],
});
const calc = (x = base()) => resumir(x, "2", range, agora);
it("distingue pedidos, quantidades e receita, incluindo juros", () => {
  const r = calc();
  expect(r.pedidos).toBe(1);
  expect(r.ticket).toBe(10001);
  expect(r.mix.armacoes).toEqual({ un: 2, valor: 8001 });
  expect(r.mix.acessorios).toEqual({ un: 5, valor: 2000 });
  expect(r.horas[18]).toBe(10001);
  expect(r.meios).toEqual([["Pix", 10001]]);
  expect(r.ranking[0].nome).toBe("Estojo");
});
it("conserva cada centavo e desempata pela ordem dos itens", () => {
  expect(ratear(100, [1, 1, 1])).toEqual([34, 33, 33]);
  for (let i = 1; i < 500; i++) expect(ratear(i, [17, 93, i, 0]).reduce((a, b) => a + b, 0)).toBe(i);
});
it.each(["Receituário", "Solar", "Clip-on"])("reconhece %s", (category) =>
  expect(grupo({ category } as Produto)).toBe("armacoes"),
);
it("não inventa categoria", () => expect(grupo({ category: "" } as Produto)).toBe("outros"));
it("elimina venda cancelada, consignação e outra filial", () => {
  const x = base(),
    v = x.vendas[0];
  x.vendas.push(
    { ...v, id: "2", status: "cancelada" },
    { ...v, id: "3", origin: "consignado" },
    { ...v, id: "4", filial_id: "1" },
  );
  expect(calc(x).total).toBe(10001);
  expect(calc(x).semItens).toBe(0);
});
it("usa total corrigido pelo PDV e tira somente o item cancelado", () => {
  const x = base();
  x.itens[1].status = "cancelado";
  x.vendas[0].total = 80;
  expect(calc(x).mix.acessorios.un).toBe(0);
  expect(calc(x).mix.armacoes.valor).toBe(8000);
});
it("alerta venda sem itens sem perder a receita", () => {
  const x = base();
  x.itens = [];
  expect(calc(x).semItens).toBe(1);
  expect(calc(x).mix.outros.valor).toBe(10001);
});
it("não sugere compra sem produto ou sem saldo", () => {
  const x = base();
  x.saldos = [];
  x.produtos.pop();
  const r = calc(x);
  expect(r.semFicha).toBe(5);
  expect(r.semSaldo).toBe(1);
  expect(recomprar(r.todos, 15)).toEqual([]);
});
it("sinaliza um único pedido mesmo em duas linhas", () => {
  const x = base();
  x.itens.push({ ...x.itens[0], id: "extra", quantity: 3 });
  const r = calc(x);
  expect(recomprar(r.todos, 15)[0]).toMatchObject({ repor: 3, pedidos30: 1, un30: 5, saldo: 0 });
  expect(recomprar(r.todos, 7)[0].repor).toBe(2);
  expect(recomprar(r.todos, 30)[0].repor).toBe(5);
});
it("mantém cobertura por filial em Todas", () => {
  const x = base();
  x.vendas.push({ ...x.vendas[0], id: "outra", filial_id: "1" });
  x.itens.push({ ...x.itens[0], id: "k", venda_id: "outra" });
  x.saldos.push({ ...x.saldos[0], id: "u", filial_id: "1", quantidade: 70 });
  const r = resumir(x, "all", range, agora);
  expect(r.ranking).toHaveLength(3);
  expect(recomprar(r.todos, 15).map((l) => l.filial)).toEqual(["2"]);
});
it("usa olho da parafusada e linha da ficha", () => {
  expect(perfil(calc().ranking, 0)).toEqual([["Gatinho", 2]]);
  expect(perfil(calc().ranking, 2)).toEqual([["Gold", 2]]);
});
it("separa período histórico e 30 dias corridos", () => {
  const x = base(),
    antigo = new Date(2025, 0, 1),
    periodo = { from: antigo, to: antigo };
  expect(janelas(periodo, agora).blocos).toHaveLength(2);
  const r = resumir(x, "2", periodo, agora);
  expect(r.total).toBe(0);
  expect(recomprar(r.todos, 15)).toHaveLength(1);
  x.vendas[0].created_at = new Date(2026, 10, 15, 23, 59).toISOString();
  expect(calc(x).todos).toHaveLength(0);
});
it("pagina mesmo com limite menor no servidor", async () => {
  const r = await paginar(async (a) => ({
    count: 1002,
    error: null,
    data: Array.from({ length: Math.min(123, 1002 - a) }, (_, i) => ({ id: String(i + a) })),
  }));
  expect(r).toHaveLength(1002);
});
it("recusa paginação inconsistente", async () => {
  await expect(paginar(async () => ({ count: 2, error: null, data: [{ id: "1" }] }))).rejects.toThrow();
  await expect(paginar(async () => ({ count: 1, error: null, data: [] }))).rejects.toThrow();
});
it("não usa inativos para sugerir compra", () => {
  const x = base();
  x.produtos[0].status = "inativo";
  expect(recomprar(calc(x).todos, 15)).toHaveLength(0);
});

it("mantém o total por hora, dia e mês e mostra intervalos sem venda", () => {
  const r = calc();
  const horas = serie(r, range);
  expect(horas).toHaveLength(24);
  expect(horas.reduce((s, p) => s + p.valor, 0)).toBe(10001);
  const dias = serie(r, { from: new Date(2026, 11, 13), to: agora });
  expect(dias.map(p => p.valor)).toEqual([0, 0, 10001]);
  const meses = serie(r, { from: new Date(2026, 9, 30), to: agora });
  expect(meses.map(p => p.valor)).toEqual([0, 0, 10001]);
});

it.each([[2024,1,29],[2026,1,28],[2026,3,30],[2026,11,31]])(
  "o mês inteiro reserva os dias futuros inclusive no primeiro dia de %i/%i", (ano,mes,n)=>{
    const dia = new Date(ano,mes,1,10);
    const intervalo = { from: dia, to: dia };
    const pontos=serie(resumir(base(),"all",intervalo,dia),intervalo,"month");
    expect(pontos).toHaveLength(n);
    expect(pontos[0].futuro).toBe(false);
    expect(pontos.filter(p=>p.futuro)).toHaveLength(n-1);
    expect(pontos[n-1].eixo).toBe(String(n));
  });

it("compara o valor das vendas concluídas por filial, sem contar o número de itens",()=>{
  const x=base(), modelo=x.vendas[0]; let seq=0;
  const periodo={from:new Date(2026,11,1),to:agora};
  function venda(dia:number,filial_id:string,total:number,status="concluida",origin="stock"){
    return {...modelo,id:String(++seq),created_at:new Date(2026,11,dia,11).toISOString(),filial_id,total,status,origin};
  }
  x.vendas=[
    venda(1,"1",550),venda(1,"1",150),venda(1,"2",300),
    venda(2,"1",700),venda(2,"2",1300),venda(2,"1",5000,"cancelada"),
    venda(3,"1",750),venda(3,"2",750),venda(3,"2",999,"concluida","consignado"),
  ];
  const r=resumir(x,"all",periodo,agora),p=serie(r,periodo,"month");
  expect(p.slice(0,4).map(d=>d.valor)).toEqual([100000,200000,150000,0]);
  expect(p.slice(0,4).map(d=>lider(d.lojas))).toEqual(["1","2","empate",""]);
  expect(p.reduce((s,d)=>s+d.valor,0)).toBe(r.total);
  const loja=serie(resumir(x,"1",periodo,agora),periodo,"month");
  expect(loja[0].valor).toBe(70000);
  expect(loja[0].lojas.has("2")).toBe(false);
});
