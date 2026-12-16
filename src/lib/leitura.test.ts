import { describe, it, expect } from "vitest";
import { Trava, porHaste } from "./leitura";
import type { DbProduct } from "@/hooks/useSupabaseData";
const p = {
  id: "1",
  model: "MY4246",
  classificacao: "C1",
  lens_size: 53,
  bridge_size: 17,
  temple_size: 140,
} as DbProduct;
describe("Câmera do PDV", () => {
  it("confere referência, cor e medidas", () => {
    expect(porHaste("MY4246 53-17-140 C-1", [p])).toEqual({
      itens: [p],
      exato: true,
    });
  });
  it("exige confirmação sem cor", () =>
    expect(porHaste("MY4246", [p])).toEqual({ itens: [p], exato: false }));
  it.each([
    "MY4246 53-17-140 C2",
    "MY4246 53017-140 C1",
    "IMY4246 53-17-140 C1",
    "MY42A6 53-17-140 C1",
  ])("bloqueia divergência %s", (txt) =>
    expect(porHaste(txt, [p]).itens).toHaveLength(0),
  );
  it("não escolhe entre cadastros iguais", () => {
    expect(porHaste("MY4246 53-17-140 C1", [p, p]).exato).toBe(false);
  });
  it("ignora referência desconhecida", () =>
    expect(porHaste("X3035 53-17-140 C1", [p]).itens).toHaveLength(0));
  it("só repete depois de outra peça", () => {
    const t = new Trava();
    expect(t.confirmar("1", 0)).toBe(false);
    expect(t.confirmar("1", 3000)).toBe(false);
    expect(t.confirmar("1", 3300)).toBe(true);
    t.registrar("1");
    expect(t.confirmar("1", 3500)).toBe(false);
    expect(t.confirmar("1", 3700)).toBe(false);
    t.registrar("2");
    expect(t.confirmar("1", 3900)).toBe(false);
    expect(t.confirmar("1", 4100)).toBe(true);
  });
});
describe("Reflexos e símbolo na haste", () => {
  const p = {
    model: "99018",
    classificacao: "C6",
    lens_size: 56,
    bridge_size: 18,
    temple_size: 148,
  } as DbProduct;
  it.each(["560 18148 C6", "QTE 560 18-148-C6-C6", "R9018 56 018-148 TE TE"])(
    "rejeita leitura parcial %s",
    (texto) => {
      expect(porHaste(texto, [p])).toMatchObject({ itens: [], exato: false });
    },
  );
  it.each(["56018148 C5", "56018148", "56018149 C6"])(
    "descarta pista insuficiente %s",
    (texto) => {
      expect(porHaste(texto, [p]).itens).toHaveLength(0);
    },
  );
});

describe("Lente e haste", () => {
  const cores = ["C1", "C2", "C3", "C5", "C7"].map((c) => ({
    ...p,
    model: "BS91010",
    classificacao: c,
    id: c,
  }));
  it("mostra todas as cores na lente sem lançamento automático", () => {
    for (const texto of [
      "BS91010",
      "BS91010 53□17-140",
      "BS91010 53-17-140 C1",
    ])
      expect(porHaste(texto, cores, true)).toEqual({
        itens: cores,
        exato: false,
      });
  });
  it("separa a cor na haste", () =>
    expect(porHaste("BS91010 53□17-140 C7 CE", cores)).toEqual({
      itens: [cores[4]],
      exato: true,
    }));
  it("bloqueia as duas trocas vistas no balcão", () => {
    const itens = [
      { ...p, model: "4258", lens_size: 54, bridge_size: 16 },
      { ...p, model: "59515", bridge_size: 18, temple_size: 143 },
    ];
    for (const t of ["MY4258 54□16-140", "59519 53□17-143", "59515 53□17-143"])
      for (const lente of [true, false])
        expect(porHaste(t, itens, lente).itens).toHaveLength(0);
  });
});
it("interpreta zero no lugar do quadrado somente com medidas válidas na lente", () => {
  expect(porHaste("MY4246 53017-140", [p], true)).toEqual({
    itens: [p],
    exato: false,
  });
  expect(porHaste("MY4246 53018-140", [p], true).itens).toHaveLength(0);
});

import { sugerir } from "./leitura";
import amostras from "../test/dados/amostras.json";
describe("Sugestões de texto da simulação", () => {
  const catalogo = amostras as DbProduct[];
  it.each([
    ["LG3005 530017-145","LG3005","C6"],
    ["07-027 450119-124 C6","OT-027","C6"],
    ["0T-027 450019-124 C2","OT-027","C2"],
    ["59515 53018-143","59515","C5"],
    ["9927P","9927P","C5"],
    ["MY4246 53□17-140 C1","MY4246","C1"],
  ])("sugere com confirmação %s",(t,modelo,cor)=>{
    const r=sugerir(t,catalogo);
    expect(r.exato).toBe(false);
    expect(r.itens.map(p=>[p.model,p.classificacao])).toEqual([[modelo,cor]]);
  });
  it.each(["07-027","OT-027 450119-125 C2", "59515 53017-143","4246 53-17-140 C1","MY4246 53-17-140 C2","OT-027 C5", "53 17 145","LG3005 53-15-145"])("não sugere para %s",t=>{
    expect(sugerir(t,catalogo).itens).toHaveLength(0);
  });
  it("não escolhe cor ausente",()=>{
    const r=sugerir("OT-027 450019-124",catalogo);
    expect(r.cor).toBe("");
    expect(r.itens).toHaveLength(2);
  });
});

import { catalogoEnsaio } from "../test/dados/catalogoEnsaio";
describe("Hastes e lentes do vídeo de 11/12", () => {
  it.each([
    ["59515 53018-143 C-2", "59515 · C2 · 53□18-143"],
    ["VS-36077 52017-145 C3", "VS-36077 · C3 · 52□17-145"],
    ["LG3005 53017-145 C6", "LG3005 · C6 · 53□17-145"],
    ["BS91010 C1 53021-144", "BS91010 · C1 · 53□21-144"],
    ["BS91010 C7 53021-144", "BS91010 · C7 · 53□21-144"],
    ["BS91010C753□21-144", "BS91010 · C7 · 53□21-144"],
    ["BS91010 5321144 C1", "BS91010 · C1 · 53□21-144"],
    ["OT7000 49021-145 C1", "OT7000 · C1 · 49□21-145"],
    ["OT-027 45019-124 C6", "OT-027 · C6 · 45□19-124"],
    ["MY4258 54016140", "MY4258 · 54□16-140"],
    ["MY4246 53017-140", "MY4246 · 53□17-140"],
    ["59515 53018-143", "59515 · 53□18-143"],
    ["P530 C7 60018-139", "P530 · C7 · 60□18-139"],
  ])("normaliza %s", (texto, esperado) => {
    const r = sugerir(texto, catalogoEnsaio);
    expect(r.leitura).toBe(esperado);
    expect(r.itens.length).toBeGreaterThan(0);
    if (r.cor) {
      expect(r.itens).toHaveLength(1);
      expect(r.itens[0].classificacao).toEqual(r.cor);
    } else if (r.modelo.startsWith("MY")) {
      expect(r.itens.map(p => p.classificacao)).toEqual(["C1","C2"]);
    }
    expect(r.exato).toBe(false);
  });
  it.each(["BS91010 C1 53021-7144", "9515 53018-143 C3", "59515 53018-143 C3",
    "VS-36077 52017-145 C2", "BS91010 C1 53021-1444", "BS91010 C1 53022-144",
    "BS91010 C1 53021-144 C7", "BS91010 C1 563021-144", "BS9110 C7 53021-144",
    "OT7000 49021-145 C8", "OT700 49021-145 C1", "OT7000 49021-145 C10",
    "000 49021-145 C1","OT7000 C1 49021-140"])("rejeita %s", texto=>{
    expect(sugerir(texto,catalogoEnsaio).itens).toHaveLength(0);
  });
  it("preserva cores de dois dígitos e zeros no meio das medidas",()=>{
    const base={...p, model:"Z0010",classificacao:"C10",lens_size:50,bridge_size:20,temple_size:140};
    expect(sugerir("Z0010 C10 50020-140",[base]).leitura).toBe("Z0010 · C10 · 50□20-140");
  });
  it("não cria etiquetas nem fotos falsas",()=>{
    const opcoes = catalogoEnsaio.filter(p=>p.id.startsWith("sim-"));
    expect(opcoes.length).toBe(5);
    expect(opcoes.every(p=>!p.barcode && !p.image_url)).toBe(true);
  });
});

import {criarFunil} from "./leitura";
it("reduz candidatos por medida, mantendo as cores e ignorando o zero separador",()=>{
 const base=catalogoEnsaio[0];
 const a={...base, lens_size:54,bridge_size:15,temple_size:143};
 const b={...a,bridge_size:18};
 const c={...a,temple_size:144};
 const d={...a,classificacao:"C2"};
 const funil=criarFunil([a,b,c,d,{...a,is_acessorio:true},{...a,status:"inactive"}]);
 expect(funil("143")?.itens).toEqual([a,b,d]);
 for(const texto of ["15-143","54□15-143","54015-143","VI 54 015-143 C2"])expect(funil(texto)?.itens).toEqual([a,d]);
 expect(funil("□15")?.itens).toEqual([a,c,d]);
 expect(funil("MY4143")).toBeNull();
 expect(funil("□20-160")?.itens).toEqual([]);
});
import {funilContinuo} from "./leitura";
it("combina pistas recentes e descarta medidas antigas e incompatíveis",()=>{
 const a={...catalogoEnsaio[0],bridge_size:15,temple_size:143};
 const b={...a,temple_size:144},c={...a,bridge_size:20};
 const filtrar=funilContinuo([a,b,c]);
 expect(filtrar(["143"],1)?.itens).toEqual([a,c]);
 expect(filtrar(["□15"],710)?.itens).toEqual([a]);
 expect(filtrar(["144"],860)?.itens).toEqual([b]);
 expect(filtrar(["□15"],4000)?.itens).toEqual([a,b]);
 expect(filtrar([],4500)).toBeNull();
});
