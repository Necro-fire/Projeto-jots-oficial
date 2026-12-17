import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { prepararLeitor, usarLeitor } from "@/lib/ocrCadastro";
import { separarMedidas } from "@/lib/separadorMedidas";

const criar = vi.hoisted(() => vi.fn());
vi.mock("@/lib/optica", () => ({ iniciarOCR: criar }));
const concluir = async () => "ok";
const terminar = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("Worker", class {});
  criar.mockResolvedValue({ terminate: terminar });
});
afterEach(async () => {
  window.dispatchEvent(new Event("pagehide"));
  await Promise.resolve();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("reaproveita a preparação da câmera entre fotos, libera no repouso e ao sair", async () => {
  prepararLeitor();
  for (let i = 0; i < 80; i++) {
    expect(await usarLeitor(undefined, concluir)).toBe("ok");
    await vi.advanceTimersByTimeAsync(1000);
  }
  expect(criar).toHaveBeenCalledTimes(1);
  expect(criar).toHaveBeenCalledWith("cadastro");
  expect(terminar).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(119000);
  expect(terminar).toHaveBeenCalledTimes(1);
  await usarLeitor(undefined, concluir);
  window.dispatchEvent(new Event("pagehide"));
  await Promise.resolve();
  expect(criar).toHaveBeenCalledTimes(2);
  expect(terminar).toHaveBeenCalledTimes(2);
});
it("recupera a leitura após falha de inicialização e erro de reconhecimento", async () => {
  criar.mockRejectedValueOnce(new Error("início"));
  await expect(usarLeitor(undefined, concluir)).rejects.toThrow("início");
  await expect(usarLeitor(undefined, async () => {throw Error("foto")})).rejects.toThrow("foto");
  expect(await usarLeitor(undefined, concluir)).toBe("ok");
  expect(criar).toHaveBeenCalledTimes(3);
  expect(terminar).toHaveBeenCalledTimes(1);
});
it("dispensa a leitura cancelada enquanto o leitor inicia e aproveita o início na próxima foto", async () => {
  const controle = new AbortController();
  const ler = vi.fn(concluir);
  const primeira = usarLeitor(controle.signal, ler);
  controle.abort();
  expect(await primeira).toBe("");
  expect(ler).not.toHaveBeenCalled();
  expect(await usarLeitor(undefined, concluir)).toBe("ok");
  expect(criar).toHaveBeenCalledTimes(1);
});
it("encerra o leitor em uso ao cancelar e descarta um início vencido sem parar o sucessor", async () => {
  const controle = new AbortController();
  await usarLeitor(controle.signal, async () => {controle.abort(); return ""});
  expect(terminar).toHaveBeenCalledTimes(1);
  let iniciar!: () => void;
  const atrasado = vi.fn();
  criar.mockImplementationOnce(() => new Promise(resolve => {
    iniciar = () => resolve({ terminate: atrasado });
  }));
  const foto = usarLeitor(undefined, concluir);
  await vi.advanceTimersByTimeAsync(25001);
  expect(await usarLeitor(undefined, concluir)).toBe("ok");
  iniciar();
  expect(await foto).toBe("");
  await Promise.resolve();
  expect(atrasado).toHaveBeenCalledTimes(1);
  expect(await usarLeitor(undefined, concluir)).toBe("ok");
  expect(criar).toHaveBeenCalledTimes(3);
});

function faixa(simbolo: "quadrado" | "duplo" | "zero", fundo: number) {
  const w = 460, h = 160;
  const d = new Uint8ClampedArray(w*h*4).fill(fundo);
  for (let i=0; i<14; i++) {
    const especial = i===6 || (i===8 && simbolo==="duplo");
    for (let y=0; y<20; y++) for (let x=0; x<20; x++) {
      const r = Math.hypot(x-9.5,y-9.5);
      const borda = simbolo==="zero" ? r>6 && r<10 : x<3 || x>=17 || y<3 || y>=17;
      if (especial ? borda : x<8) d[4*((y+70)*w+i*30+x)+1]=255-fundo;
    }
  }
  return separarMedidas(d,w,h);
}
it("só trata um quadrado bem definido, em letras claras ou escuras", () => {
  for (const fundo of [0,255]) {
    expect(faixa("quadrado",fundo)).toBeTypeOf("function");
    expect(faixa("duplo",fundo)).toBeUndefined();
    expect(faixa("zero",fundo)).toBeUndefined();
  }
});
