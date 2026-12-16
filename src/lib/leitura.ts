import type { DbProduct } from "@/hooks/useSupabaseData";

const normal = (s = "") => (s || "").toUpperCase().replace(/[\s□–-]/g, "");

// Só aceita a referência inteira. Medidas, quando presentes, devem coincidir.
export function porHaste(texto: string, produtos: DbProduct[], lente = false) {
  const linha = normal(texto);
  const vazio = { itens: [] as DbProduct[], exato: false };
  if (!linha || /[^A-Z0-9]/.test(linha)) return vazio;
  const achados = produtos.flatMap((p) => {
    const ref = normal(p.model || p.referencia);
    if (ref.length < 4 || !linha.startsWith(ref)) return [];
    let resto = linha.slice(ref.length);
    const cor = normal(p.classificacao);
    const medidas =
      p.lens_size && p.bridge_size && p.temple_size
        ? String(p.lens_size) + p.bridge_size + p.temple_size
        : "";
    // Na lente, o quadrado impresso pode virar zero. Só aceitar se as três medidas coincidirem.
    if (
      lente &&
      medidas &&
      resto === String(p.lens_size) + "0" + p.bridge_size + p.temple_size
    )
      resto = medidas;
    const completo =
      !!medidas && (resto === medidas || resto.startsWith(medidas + "C"));
    const sufixo = completo ? resto.slice(medidas.length) : resto;
    if (
      sufixo &&
      (!/^C\d{1,3}(CE)?$/.test(sufixo) || sufixo.replace(/CE$/, "") !== cor)
    )
      return [];
    return [{ p, ref, completo, comCor: !!sufixo }];
  });
  if (!achados.length || new Set(achados.map((a) => a.ref)).size !== 1)
    return vazio;
  const a = achados[0];
  const itens =
    lente && a.comCor
      ? produtos.filter(
          (p) =>
            normal(p.model || p.referencia) === a.ref &&
            (!a.completo ||
              (p.lens_size === a.p.lens_size &&
                p.bridge_size === a.p.bridge_size &&
                p.temple_size === a.p.temple_size)),
        )
      : achados.map((a) => a.p);
  return {
    itens,
    exato: !lente && itens.length === 1 && a.completo && a.comCor,
  };
}

export class Trava {
  ultimo = "";
  anterior = "";
  quando = 0;
  confirmar(id: string, agora: number) {
    const ok =
      id !== this.ultimo && this.anterior === id && agora - this.quando < 2200;
    this.anterior = id;
    this.quando = agora;
    return ok;
  }
  registrar(id: string) {
    this.ultimo = id;
    this.anterior = "";
  }
}

// Aceita o símbolo confundido pelo OCR somente entre as duas medidas
// conhecidas. Preserva os zeros do modelo, da cor e das medidas.
function conferirMedidas(bloco: string, p: DbProduct) {
  if (!p.lens_size || !p.bridge_size || !p.temple_size) return false;
  const lente = String(p.lens_size);
  const final = String(p.bridge_size) + p.temple_size;
  if (bloco.length < lente.length + final.length ||
      !bloco.startsWith(lente) || !bloco.endsWith(final)) return false;
  return /^[□01OIUDQ3]{0,2}$/.test(bloco.slice(lente.length, -final.length));
}

function interpretar(resto: string, p: DbProduct, literal: boolean) {
  // A cor pode vir logo após o modelo ou no fim da haste. Delimitar pela
  // tabela de medidas evita interpretar "C1 53" como a cor "C153".
  const partes: { cor: string; medidas: boolean }[] = [];
  if (literal && (!resto || /^C[0-9]{1,3}(CE)?$/.test(resto))) {
    partes.push({ cor: resto.replace(/CE$/, ""), medidas: false });
  }
  const final = resto.match(/C[0-9]{1,3}(?:CE)?$/)?.[0] || "";
  if (conferirMedidas(resto.slice(0, resto.length - final.length), p)) {
    partes.push({ cor: final.replace(/CE$/, ""), medidas: true });
  }
  if (resto.startsWith("C")) {
    for (let n = 2; n <= 4; n++) {
      const cor = resto.slice(0, n);
      if (/^C[0-9]{1,3}$/.test(cor) &&
          conferirMedidas(resto.slice(n).replace(/CE$/, ""), p))
        partes.push({ cor, medidas: true });
    }
  }
  return partes;
}

// Sugestões para conferência. A inclusão sempre exige ação do operador.
export function sugerir(texto: string, produtos: DbProduct[], lente = false) {
  const linha = texto.toUpperCase().replace(/[\s–—-]/g, "");
  const vazio = { itens: [] as DbProduct[], exato: false, cor: "", modelo: "", leitura: "" };
  if (!linha || /[^A-Z0-9□]/.test(linha)) return vazio;
  const matches = produtos.flatMap(p => {
    if(p.is_acessorio || (p.status && p.status!=="active")) return [];
    const ref = normal(p.model || p.referencia);
    if (!ref || linha.length < ref.length) return [];
    if (ref.length < 4 && !linha.startsWith(ref)) return [];
    const prefixo = linha.slice(0, ref.length);
    // Recupera B/8, S/5 e I/1 apenas com todas as medidas conferidas.
    const parecido = [...ref].every((c, i) =>
      c === prefixo[i] || ["B8","S5","I1","O0"].some(par=>par.includes(c) && par.includes(prefixo[i])) ||
      (c === "T" && /[71]/.test(prefixo[i])) || (c === "G" && prefixo[i] === "6"));
    if (!parecido) return [];
    const resto=linha.slice(ref.length);
    // Lentes com apenas olho e ponte. Exige modelo literal e ambas as medidas.
    if(lente && prefixo===ref && ref.length>=4 && p.lens_size && p.bridge_size &&
      [p.lens_size+"□"+p.bridge_size,p.lens_size+"0"+p.bridge_size].includes(resto))
      return [{p,ref,cor:"",medidas:false}];
    return interpretar(resto, p, prefixo === ref && ref.length >= 4)
      .map(parte => ({ p, ref, ...parte }));
  });
  if (!matches.length) return vazio;
  const { cor: detectada, p, ref, medidas } = matches[0];
  if (matches.some(m => m.ref !== ref || m.cor !== detectada || m.medidas !== medidas)) return vazio;
  // Na lente nenhum caractere do OCR pode eliminar uma cor da escolha.
  const cor = lente ? "" : detectada;
  const modelo = p.model || p.referencia;
  const leitura = [modelo, cor, medidas && (p.lens_size + "□" + p.bridge_size + "-" + p.temple_size)]
    .filter(Boolean).join(" · ");
  return {
    itens: matches.filter(m => !cor || normal(m.p.classificacao) === cor).map(m => m.p),
    exato: false, cor, modelo, leitura,
  };
}

// Índices por medida. Um número de modelo sozinho nunca autoriza inclusão.
export function criarFunil(produtos: DbProduct[]) {
  const ativos = produtos.filter(p=>!p.is_acessorio && p.status==="active");
  const indice = new Map<string,Set<DbProduct>>();
  for (const p of ativos) {
    for (const k of ["lens_size","bridge_size","temple_size"] as const) {
      if (!p[k]) continue;
      const token = k+"="+Number(p[k]);
      if (!indice.has(token)) indice.set(token,new Set());
      indice.get(token)!.add(p);
    }
  }
  return (texto:string)=>{
    const t=texto.toUpperCase().trim().replace(/[–—]/g,"-").replace(/\s*C\s*\d{1,3}(?:\s*CE)?$/,"").trim();
    const trio=t.match(/(?:^|\s)([3-7]\d)\s*(?:[□▢◻▫口0OQD]|\s)\s*(0[6-9]|[12]\d|30)(?:[ -]*(1[0-6]\d))?$/);
    const fim=t.match(/(?:^|[□▢◻▫口\s])(0[6-9]|[12]\d|30)\s*[- ]\s*(1[0-6]\d)$/);
    const ponte=t.match(/[□▢◻▫口]\s*(0[6-9]|[12]\d|30)$/);
    const haste=t.match(/(?:^|[- ])(1[0-6]\d)$/);
    const olho=trio?.[1], b=trio?.[2]||fim?.[1]||ponte?.[1], h=trio?.[3]||fim?.[2]||haste?.[1];
    const filtros=[olho && "lens_size="+olho,b && "bridge_size="+Number(b),h && "temple_size="+h].filter(Boolean) as string[];
    if(!filtros.length)return null;
    const grupos=filtros.map(k=>indice.get(k) || new Set<DbProduct>()).sort((a,b)=>a.size-b.size);
    const itens=[...grupos[0]].filter(p=>grupos.every(g=>g.has(p)));
    const resumo=[olho && "Olho "+olho,b && "Ponte "+b,h && "Haste "+h].filter(Boolean).join(" · ");
    return {resumo,itens,quantidade:filtros.length};
  }
}

// Só a lista de sugestões usa o histórico curto. A identificação continua
// independente, para que uma medida errada não exclua a referência real.
export function funilContinuo(produtos: DbProduct[]){
 const filtrar=criarFunil(produtos);
 let anterior:ReturnType<typeof filtrar>=null;
 let inicio=0;
 return (textos:string[],agora:number)=>{
   let atual:ReturnType<typeof filtrar>=null;
   for(const texto of textos){
     const p=filtrar(texto);
     if(p && (!atual || p.quantidade>atual.quantidade))atual=p;
   }
   if(!atual){anterior=null;return null}
   if(anterior && agora-inicio<2200){
     const comuns=atual.itens.filter(p=>anterior!.itens.includes(p));
     if(comuns.length){
       const partes=[...new Set([...anterior.resumo.split(" · "),...atual.resumo.split(" · ")])];
       anterior={resumo:partes.join(" · "),quantidade:partes.length,itens:comuns};
       return anterior;
     }
   }
   inicio=agora;anterior=atual;return atual;
 }
}
