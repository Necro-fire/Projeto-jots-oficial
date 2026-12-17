import { useLayoutEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, X } from "lucide-react";
import { ESTILOS, GENEROS, MATERIAIS_ARO, MATERIAIS_HASTE, PONTES_ARMACAO, TIPOS_HASTE, TODAS_CORES } from "@/data/productConstants";
import { semAro, type Ficha } from "@/lib/cadastroFoto";
import { sugestaoFiscal } from "@/lib/fiscalFoto";

const campos = {
  material: ["Material", [...MATERIAIS_ARO, "Plástico"]],
  materialHaste: ["Material da haste", MATERIAIS_HASTE],
  tipoHaste: ["Tipo de haste", ["Comum", ...TIPOS_HASTE]],
  ponteArmacao: ["Ponte da armação", PONTES_ARMACAO],
  tipo: ["Categoria", ["Grau", "Solar", "Clip-on"]],
  solar: ["Produto para o NCM", ["armacao", "completo"]],
  formato: ["Formato", ESTILOS],
  genero: ["Gênero", GENEROS],
  formatoOlho: ["Formato do olho", ESTILOS.filter(v => !semAro(v) && v !== "Fio de Nylon")],
  aro: ["Cor do aro", TODAS_CORES],
  corHaste: ["Cor da haste", TODAS_CORES],
} as const;
type Campo = keyof typeof campos;
const rotulo = (valor: string) => {
  if (valor === "Grau") return "Receituário";
  if (valor === "armacao") return "Só a armação";
  if (valor === "completo") return "Óculos de sol completos";
  return valor;
};
type Opcoes = {
  celular?: boolean;
  f: Ficha;
  solar: string;
  ncm: string;
  alterar: (dados: Partial<Ficha>) => void;
  definirSolar: (valor: string) => void;
  classe: string;
};

// Um único seletor permanece aberto na sequência. O iPhone não precisa reabrir
// um menu nativo sem um novo gesto, nem disparar "change" ao confirmar a sugestão.
export function useEscolhasPeca({ celular, f, solar, ncm, alterar, definirSolar, classe }: Opcoes) {
  const [passos, mudar] = useState<Campo[]>([]);
  const atual = passos[passos.length - 1];
  const janela = useRef<HTMLDialogElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const quantidade = useRef<HTMLInputElement>(null);
  const codigo = useRef<HTMLInputElement>(null);
  const valor = (k: Campo) => k === "solar" ? solar : f[k] || "";
  const vazio = (k: Campo) => k === "solar" ? "Escolher ou informar o NCM acima"
    : ["aro", "corHaste", "formatoOlho"].includes(k) ? "Escolher" : "A conferir";

  useLayoutEffect(() => {
    if (!atual || !celular) return;
    const el = janela.current;
    if (!el) return;
    if (!el.open) {
      if (el.showModal) el.showModal();
      else el.setAttribute("open", "");
    }
    titulo.current?.focus({preventScroll:true});
    el.scrollTop = 0;
  }, [atual, celular]);

  function encerrar(destino?: HTMLInputElement | null) {
    janela.current?.close?.();
    mudar([]);
    if (destino) {
      destino.focus({preventScroll:true});
      destino.scrollIntoView?.({block:"center"});
    }
  }

  function escolher(k: Campo, v: string) {
    if (k === "solar") definirSolar(v);
    else if (k === "tipo") alterar({tipo:v, tipoManual:true});
    else alterar({[k]:v});
    if (!celular) return;
    if (!v) return encerrar(k === "solar" ? codigo.current : null);
    const seguir = (proximo: Campo) => mudar([...passos, proximo]);
    if (k === "material" || k === "tipo" || k === "solar") {
      const categoria = k === "tipo" ? v : f.tipo;
      const produto = k === "solar" ? v : k === "tipo" ? "" : solar;
      if (!categoria) return seguir("tipo");
      if (categoria === "Solar" && !produto) return seguir("solar");
      const material = k === "material" ? v : f.material;
      const mantemCodigo = k === "material" && (material === f.material || produto === "completo");
      if (!/^[0-9]{8}$/.test(mantemCodigo ? ncm : sugestaoFiscal(material, categoria, produto))) return encerrar(codigo.current);
      return seguir("formato");
    }
    if (k === "materialHaste") return seguir("tipoHaste");
    if (k === "tipoHaste") return seguir("ponteArmacao");
    if (k === "ponteArmacao") return encerrar(quantidade.current);
    if (k === "formato") return seguir("genero");
    if (k === "genero") return seguir(semAro(f.formato) ? "formatoOlho" : "aro");
    if (k === "corHaste") return encerrar(quantidade.current);
    seguir("corHaste");
  }

  function campo(k: Campo) {
    const [nome, lista] = campos[k];
    const atualValor = valor(k);
    const largura = k === "solar" ? "col-span-2" : "min-w-0";
    if (!celular) return <label className={largura}>{nome}
      <select aria-label={nome} className={classe} value={atualValor} required={["aro","corHaste","formatoOlho"].includes(k)}
        onChange={e=>escolher(k, e.target.value)}>
        {k!=="tipoHaste" && k!=="ponteArmacao" && <option value="">{vazio(k)}</option>}
        {lista.map(v=><option key={v} value={v}>{rotulo(v)}</option>)}
      </select>
    </label>;
    return <div className={largura}>{nome}
      <button type="button" aria-haspopup="dialog" aria-expanded={atual===k}
        aria-label={nome+" · "+(rotulo(atualValor)||vazio(k))} onClick={()=>mudar([k])}
        className={classe+" !h-auto min-h-12 !flex items-center justify-between gap-1 text-left py-1"}>
        <span className="break-words min-w-0 leading-tight">{rotulo(atualValor)||vazio(k)}</span>
        <ChevronDown size={15} className="shrink-0"/>
      </button>
    </div>;
  }

  const seletor = celular && atual && <dialog ref={janela} aria-labelledby="passo-ficha"
    onCancel={e=>{e.preventDefault();encerrar()}}
    className="fixed inset-0 m-auto w-[94vw] max-w-md max-h-[80dvh] overflow-y-auto overscroll-contain rounded-2xl bg-zinc-900 text-white border border-zinc-700 p-0 backdrop:bg-black/75">
    <div className="sticky top-0 bg-zinc-900 px-3 pt-2 pb-3 border-b border-zinc-700">
      <div className="flex items-center gap-2">
        {passos.length>1 && <button type="button" aria-label="Campo anterior" className="p-3"
          onClick={()=>mudar(passos.slice(0,-1))}><ChevronLeft size={20}/></button>}
        <h3 tabIndex={-1} ref={titulo} id="passo-ficha" className="flex-1 text-lg font-semibold outline-none">
          {campos[atual][0]}
        </h3>
        <button type="button" aria-label="Voltar à ficha" onClick={()=>encerrar()} className="p-3"><X size={20}/></button>
      </div>
      <p role="status" className="text-sm text-blue-200">
        {atual==="tipo" ? "Escolha a categoria para sugerir o NCM." :
          atual==="solar" ? "Confirme o que está cadastrando." :
          atual==="formato" && ncm ? "NCM " + ncm + " · Confira antes de salvar." :
          valor(atual) ? "Toque para confirmar ou trocar." : "Escolha uma opção para continuar."}
      </p>
    </div>
    <div key={atual} className="grid grid-cols-2 gap-2 p-3">
      {campos[atual][1].map(v=><button type="button" key={v} aria-pressed={v===valor(atual)}
        className="rounded-xl bg-zinc-800 border border-zinc-700 py-2 px-1 min-h-12 text-sm font-medium aria-pressed:bg-blue-600 aria-pressed:text-white"
        onClick={()=>escolher(atual,v)}>{rotulo(v)}</button>)}
      {atual!=="tipo" && atual!=="tipoHaste" && atual!=="ponteArmacao" && <button type="button" className="col-span-2 min-h-12 text-sm underline text-zinc-300"
        onClick={()=>escolher(atual,"")}>{atual==="solar" ? "Informar NCM manualmente" : "Limpar escolha"}</button>}
    </div>
  </dialog>;
  return {campo, seletor, quantidade, codigo};
}
