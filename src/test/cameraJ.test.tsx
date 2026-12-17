import { it, expect, afterEach, vi } from "vitest";
import {
  render,
  fireEvent,
  screen,
  cleanup,
  waitFor,
} from "@testing-library/react";
import CameraJ, { recorte } from "../CameraJ";
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it("recorta o centro em 4 por 3 no celular e no desktop", () => {
  expect(recorte(1080, 1920, 1)).toEqual([0, 555, 1080, 810]);
  expect(recorte(1920, 1080, 2)).toEqual([600, 270, 720, 540]);
});
it("refaz sem gravar e encaminha quatro fotos na ordem certa, liberando a câmera", async () => {
  const stop = vi.fn(),
    usar = vi.fn(),
    fechar = vi.fn();
  const track = { stop };
  vi.stubGlobal("navigator", {
    mediaDevices: {
      getUserMedia: async () => ({
        getTracks: () => [track],
        getVideoTracks: () => [track],
      }),
    },
  });
  const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  const drawImage=vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage,
  } as any);
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("arquivo");
  const { unmount } = render(
    <CameraJ inicial={0} usar={usar} fechar={fechar} />,
  );
  await waitFor(() => expect(play).toHaveBeenCalled());
  const v = document.querySelector("video")!;
  Object.defineProperties(v, {
    videoWidth: { value: 1080 },
    videoHeight: { value: 1920 },
    readyState: { value: 4 },
  });
  fireEvent.playing(v);
  const tocar = (nome: string) => fireEvent.click(screen.getByText(nome));
  tocar("Fotografar");
  expect(drawImage).toHaveBeenCalledWith(v,180,690,720,540,0,0,720,540);
  tocar("Refazer");
  tocar("2×");
  expect(usar).not.toHaveBeenCalled();
  for (let j = 0; j < 4; j++) {
    expect(v.style.transform).toBe("scale(2)");
    tocar("Fotografar");
    tocar(j === 3 ? "Usar e conferir" : "Usar e avançar");
  }
  expect(usar.mock.calls.map((c) => c[0])).toEqual([
    "haste", "lente", "frente", "lateral",
  ]);
  expect(fechar).toHaveBeenCalled();
  unmount();
  expect(stop).toHaveBeenCalled();
});
it("oferece voltar à galeria se a câmera não abrir", async () => {
  vi.stubGlobal("navigator", {
    mediaDevices: {
      getUserMedia: async () => {
        throw Error();
      },
    },
  });
  const fechar = vi.fn();
  render(<CameraJ inicial={2} usar={vi.fn()} fechar={fechar} />);
  fireEvent.click(await screen.findByText("Voltar à ficha"));
  expect(fechar).toHaveBeenCalled();
});

it("cada abertura usa 1,5× e mantém as três opções ao pular lente ou trocar a vista", async()=>{
  vi.stubGlobal("navigator",{mediaDevices:{getUserMedia:async()=>({getTracks:()=>[],getVideoTracks:()=>[]})}});
  vi.spyOn(HTMLMediaElement.prototype,"play").mockResolvedValue();
  for(const inicial of [1,2,3,0]){
    const {unmount}=render(<CameraJ inicial={inicial} fechar={vi.fn()} usar={vi.fn()}/>);
    const video=document.querySelector("video")!;
    expect(screen.getByText("1.5×")).toHaveAttribute("aria-pressed","true");
    expect(video.style.transform).toBe("scale(1.5)");
    if(inicial===1)fireEvent.click(screen.getByText("Pular lente"));
    expect(video.style.transform).toBe("scale(1.5)");
    for(const zoom of [2,1.5,1]){
      fireEvent.click(screen.getByText(zoom+"×"));
      fireEvent.click(screen.getByText("lateral"));
      expect(video.style.transform).toBe("scale("+zoom+")");
    }
    unmount();
  }
});

it("refaz apenas a frente, confere a área do catálogo e fecha sem pedir a lateral", async () => {
  vi.stubGlobal("navigator", {mediaDevices: {getUserMedia: async () => ({getTracks:()=>[], getVideoTracks:()=>[]})}});
  vi.spyOn(HTMLMediaElement.prototype,"play").mockResolvedValue();
  vi.spyOn(HTMLCanvasElement.prototype,"getContext").mockReturnValue({drawImage:vi.fn()} as any);
  vi.spyOn(HTMLCanvasElement.prototype,"toDataURL").mockReturnValue("frente nova");
  const usar=vi.fn(), fechar=vi.fn();
  render(<CameraJ inicial={2} refazerUma fechar={fechar} usar={usar} />);
  const video=document.querySelector("video")!;
  Object.defineProperties(video, {videoWidth:{value:1920}, videoHeight:{value:1080}, readyState:{value:4}});
  fireEvent.playing(video);
  expect(screen.getByText("lateral")).toBeDisabled();
  const janela = () => document.querySelector<HTMLElement>("[data-janela-catalogo]")!;
  expect(parseFloat(janela().style.height)).toBeCloseTo(100*520/840);
  fireEvent.click(screen.getByText("Fotografar"));
  expect(janela().children).toHaveLength(0);
  fireEvent.click(screen.getByText("Usar e conferir"));
  expect(usar).toHaveBeenCalledWith("frente","frente nova");
  expect(fechar).toHaveBeenCalledOnce();
});
