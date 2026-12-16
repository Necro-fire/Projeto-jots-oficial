// Sugestão independente para exportar fotos já montadas, sem recompor o rodapé.
// Passe somente JPEGs da seleção autorizada e na ordem do catálogo.
import { PDFDocument } from "pdf-lib";

export async function pdfDeJpegs(fotos: readonly Blob[]): Promise<Uint8Array> {
  if (!fotos.length) throw Error("Selecione ao menos uma foto.");
  const pdf = await PDFDocument.create();
  pdf.setTitle("JOTS · Catálogo");
  for (const [i, foto] of fotos.entries()) {
    const dados = new Uint8Array(await foto.arrayBuffer());
    if (dados[0] !== 255 || dados[1] !== 216) {
      throw Error("A imagem " + (i+1) + " precisa estar em JPEG.");
    }
    const imagem = await pdf.embedJpg(dados);
    const pagina = pdf.addPage([600, 620]);
    const escala = Math.min(600 / imagem.width, 620 / imagem.height);
    const width = imagem.width * escala, height = imagem.height * escala;
    pagina.drawImage(imagem, { x: (600 - width) / 2, y: (620 - height) / 2, width, height });
  }
  return pdf.save();
}
