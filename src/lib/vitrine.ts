import { fotosExtras } from "./montagemClip";
import { faixas } from "./precosJ";
import { semAro } from "./cadastroFoto";
import type { Ficha } from "./cadastroFoto";
export function vitrine(f: Ficha) {
  if (
    f.marca !== "J" ||
    !f.lateral ||
    !f.frente ||
    new Set([f.haste, f.frente, f.lateral]).size !== 3
  )
    return null;
  const extras = f.tipo==="Clip-on" ? fotosExtras(f.lentesExtras || []) : [];
  const info = [
    f.tipo,
    f.formato,
    semAro(f.formato) ? f.formatoOlho : f.aro && "Aro " + f.aro,
    f.corHaste && "Haste " + f.corHaste,
    f.material,
  ]
    .filter(Boolean)
    .join("  ·  ");
  const medidas = [
    ["Olho", f.lens_size],
    ["Ponte", f.bridge_size],
    ["Haste", f.temple_size],
  ]
    .filter(([, v]) => v)
    .map(([n, v]) => n + " " + v + " mm")
    .join("   /   ");
  return {
    titulo: [f.model, f.classificacao, f.faixa && faixas.includes(f.faixa) ? f.faixa : ""].filter(Boolean).join(" · "),
    info,
    medidas,
    fotos: [f.frente, f.lateral, ...extras.map(l=>l.src)],
    ...(extras.length ? {extras} : {}),
  };
}
export type Produto = NonNullable<ReturnType<typeof vitrine>>;
export function bytes(url: string) {
  return Uint8Array.from(atob(url.split(",")[1]), (s) => s.charCodeAt(0));
}
import { montar } from "./montar";
import { marcaCatalogo } from "./marcaCatalogo";
export type Ajuste = {
  suave?: boolean;
  nivel: number;
  topo: number;
  base: number;
  inteira: boolean;
};
export const padrao: Ajuste = { nivel: 0, topo: 50, base: 50, inteira: false, suave: true };
export async function compor(p: Produto, ajuste: Ajuste = padrao) {
  const [marca, imgs] = await Promise.all([
    marcaCatalogo(),
    Promise.all(p.fotos.map(async (src) => {
      const im = new Image();
      im.src = src;
      await im.decode();
      return im;
    })),
  ]);
  return montar(
    imgs,
    [ajuste.topo, ajuste.base],
    ajuste.nivel,
    ajuste.inteira,
    p,
    marca,
    ajuste.suave,
  );
}
export async function gerar(
  lista: Produto[],
  ajustes: Record<string, Ajuste> = {},
) {
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  doc.setTitle("JOTS · Catálogo");
  for (const p of lista) {
    // O PDF deve usar o mesmo enquadramento do cadastro, mesmo com ajustes de posição.
    const jpg = await compor(p, {
      ...padrao, ...ajustes[p.titulo], suave: true, nivel: 0,
    });
    const im = await doc.embedJpg(bytes(jpg));
    const page = doc.addPage([600, 620]);
    page.drawImage(im, { x: 0, y: 0, width: 600, height: 620 });
  }
  return new Blob([Uint8Array.from(await doc.save()).buffer], {
    type: "application/pdf",
  });
}

// Somente cadastros novos e edições de peças já duplas usam o novo formato.
export async function prepararImagem(f:Ficha, nova:boolean) {
  if(!nova && !f.fotoDupla) return f;
  const publico=vitrine(f);
  if(!publico)throw Error("Fotos incompletas");
  const fotoDupla=await compor(publico,{...padrao,suave:true,nivel:0});
  if(!fotoDupla.startsWith("data:image/jpeg;base64,"))throw Error("Falha na imagem");
  return {...f,fotoDupla};
}
