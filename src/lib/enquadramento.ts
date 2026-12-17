// Cada vista ocupa metade da área fotográfica. O rodapé começa em y=1060.
export const larguraVista = 1120;
export const alturaVista = 520;
export const alturaNoVisor = (alturaVista / larguraVista) * (4 / 3) * 100;

export function enquadrar(w: number, h: number, lateral: boolean, pos = 50, inteira = false, linhas = alturaVista) {
  const escala = inteira ? Math.min(larguraVista / w, linhas / h) : larguraVista / w;
  const largura = w * escala;
  const altura = h * escala;
  // Mantém a compensação de fotos verticais importadas da galeria.
  const centro = (pos + (h > w ? (lateral ? 11 : 7) : 0)) / 100;
  const y = altura <= linhas
    ? (linhas - altura) / 2
    : Math.min(0, Math.max(linhas - altura, linhas / 2 - altura * centro));
  return [(larguraVista - largura) / 2, y, largura, altura] as const;
}
