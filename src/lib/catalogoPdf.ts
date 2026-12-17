// Catálogo em PDF a partir das fotos já salvas (o rodapé faz parte da imagem).

const LOTE = 6;

/** O PDF só aceita JPEG aqui: PNG e WebP são convertidos, com fundo branco. */
export async function paraJpeg(foto: Blob): Promise<Blob> {
  const [a, b] = new Uint8Array(await foto.slice(0, 2).arrayBuffer());
  if (a === 0xff && b === 0xd8) return foto;
  const imagem = new Image();
  const url = URL.createObjectURL(foto);
  try {
    imagem.src=url;
    await imagem.decode();
  } finally { URL.revokeObjectURL(url); }
  const canvas = document.createElement("canvas");
  canvas.width = imagem.width;
  canvas.height = imagem.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Canvas indisponível");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(imagem, 0, 0);

  return new Promise((resolve, reject) =>
    canvas.toBlob((jpg) => (jpg ? resolve(jpg) : reject(Error("Falha na conversão"))), "image/jpeg", 0.92),
  );
}

async function baixar(url: string): Promise<Blob | null> {
  try {
    const resposta = await fetch(url);
    if (!resposta.ok) return null;
    return await paraJpeg(await resposta.blob());
  } catch {
    return null;
  }
}

/** Uma foto por página, na ordem recebida. Fotos que falharem ficam de fora e são contadas. */
export async function gerarCatalogoPdf(urls: string[], progresso?: (feitas: number) => void) {
  const fotos: Blob[] = [];
  let falhas = 0;
  for (let i = 0; i < urls.length; i += LOTE) {
    for (const foto of await Promise.all(urls.slice(i, i + LOTE).map(baixar))) {
      if (foto) fotos.push(foto);
      else falhas++;
    }
    progresso?.(Math.min(i + LOTE, urls.length));
  }
  const { pdfDeJpegs } = await import("./pdfDeJpegs");
  const bytes = await pdfDeJpegs(fotos);
  return {
    pdf: new Blob([Uint8Array.from(bytes).buffer], { type: "application/pdf" }),
    paginas: fotos.length,
    falhas,
  };
}
