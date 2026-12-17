import { lerFoto } from "./cadastroFoto";

// Só uma leitura pesada de cada vez no celular. Uma foto ruim não prende a próxima.
export async function lerComPrazo(foto: string, centro: number | undefined, lente: boolean, controle: AbortController) {
  const { signal } = controle;
  if (signal.aborted) return "";
  const img = new Image();
  img.src = foto;
  let parcial = "", expirou = false;
  const timer = window.setTimeout(() => {
    expirou = true;
    controle.abort();
  }, 8000);
  let encerrar!: () => void;
  const parada = new Promise<string>(resolve => { encerrar = () => resolve(expirou ? parcial : ""); });
  signal.addEventListener("abort", encerrar, { once: true });
  try {
    return await Promise.race([parada, (async () => {
      await img.decode();
      if (signal.aborted) return "";
      return lerFoto(img, centro, { signal, lente, parcial: texto => { parcial = texto; } });
    })()]);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", encerrar);
  }
}
