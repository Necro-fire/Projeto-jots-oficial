import { expect, it } from "vitest";
import { classificar, diaJots, janela, mover, type Compra, type Dados, type Ordem } from "./compradores";

const agora = Date.parse("2026-12-17T10:00:00-03:00");
const hoje = diaJots(agora);
const limites = janela(hoje,"Dia",agora);
function compra(id:string, cliente:string|null, valor:number, loja="1", quando=agora): Compra {
  return {id,client_id:cliente,client_name:cliente||"",filial_id:loja,created_at:new Date(quando).toISOString(),
    total:valor,origin:"stock",status:"concluida"};
}
function top(vendas:Compra[], filial="all", ordem:Ordem="valor", itens:Dados["itens"]=[]) {
  return classificar({vendas,itens},filial,limites,ordem);
}
it("soma a mesma ficha nas duas lojas antes de tirar os cinco maiores",()=>{
  const vendas = ["1","2"].flatMap(f=>Array.from({length:6},(_,i)=>compra(f+i,i===5?"X":f+i,100-i,f)));
  const r=top(vendas);
  expect(r.top).toHaveLength(5);
  expect(r.quantidade).toBe(11);
  expect(r.top[0]).toMatchObject({id:"X",valor:19000,pedidos:2});
  expect(r.top[0].lojas.size).toBe(2);
  for(const filial of ["1","2"]){
    expect(top(vendas,filial).top.some(c=>c.id==="X")).toBe(false);
    expect(r.lideres.get(filial)?.id).toBe(filial+"0");
  }
});
it("não reúne homônimos e não soma venda cancelada, consignada ou sem cliente",()=>{
  const vendas=[compra("a","A",48.09),{...compra("b","B",50),client_name:"A"},
    {...compra("d","A",90),status:"cancelada"},{...compra("e","A",80),origin:"consignado"},
    compra("f",null,1000),compra("g","A",1.91)];
  const r=top(vendas);
  expect(r.top.map(c=>c.id)).toEqual(["A","B"]);
  expect(r.total).toEqual({valor:10000,pecas:0,pedidos:3});
  expect(r.semCliente.valor).toBe(100000);
});
it("conta itens ativos, sem repetir o total de uma venda",()=>{
  const v=[compra("a","A",150),compra("b","B",130)];
  const itens=[{venda_id:"a",status:"active",quantity:1},{venda_id:"a",status:"cancelled",quantity:20},
    {venda_id:"b",status:"active",quantity:2},{venda_id:"b",status:"active",quantity:3}];
  expect(top(v,"all","valor",itens).top[0].id).toBe("A");
  expect(top(v,"all","pecas",itens).top[0]).toMatchObject({id:"B",valor:13000,pecas:5,pedidos:1});
});
it("fecha o dia às 03h UTC e exclui compras futuras",()=>{
  const zero=Date.parse("2026-12-17T03:00:00Z");
  const v=[zero-1,zero,agora,agora+1].map((d,i)=>compra(String(i),"A",1,"1",d));
  expect(top(v).total.pedidos).toBe(2);
  expect(classificar({vendas:v,itens:[]},"all",janela(hoje,"Histórico",agora),"valor").total.pedidos).toBe(3);
  expect(top([]).top).toEqual([]);
});
it("respeita semanas de segunda a domingo na virada de ano e fevereiro bissexto",()=>{
  expect(janela("2026-01-01","Semana",agora)).toEqual({de:"2025-12-29T03:00:00.000Z",ate:"2026-01-05T03:00:00.000Z"});
  expect(janela("2024-02-29","Mês",agora)).toEqual({de:"2024-02-01T03:00:00.000Z",ate:"2024-03-01T03:00:00.000Z"});
  expect(mover("2026-03-31","Mês",-1)).toBe("2026-02-01");
  expect(mover("2026-01-01","Dia",-1)).toBe("2025-12-31");
});
