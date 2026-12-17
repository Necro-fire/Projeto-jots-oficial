import { Sun } from "lucide-react";
import { TIPOS_LENTE } from "@/data/productConstants";
import { coresClip, opcoesSolar, type LenteExtra } from "@/lib/especificacaoFoto";

const manual = "mt-1 block w-full min-w-0 rounded-md border border-input bg-background px-2 h-11 text-base";

function Opcoes({ lista, atual }: { lista: readonly string[]; atual: string }) {
  return <>
    <option value="">Escolher</option>
    {atual && !lista.includes(atual) && <option value={atual}>{atual}</option>}
    {lista.map(nome => <option key={nome} value={nome}>{nome}</option>)}
  </>;
}

// Sem valor é diferente de Não. Um segundo toque desfaz a escolha.
function Polarizacao({ numero, valor, mudar, foto }: {
  numero?: number; valor?: string; mudar: (s: string) => void; foto: boolean;
}) {
  const titulo = numero ? "Lente " + numero + " polarizada?" : "Lente polarizada?";
  return <div role="group" aria-label={titulo} className="flex items-center justify-between gap-2 flex-wrap">
    <span className="text-sm font-medium">Lente polarizada?</span>
    <div className={"flex gap-1 rounded-xl p-1 " + (foto ? "bg-zinc-950" : "bg-muted")}>
      {["Sim", "Não"].map(opcao =>
        <button key={opcao} type="button" aria-pressed={valor === opcao}
          onClick={() => mudar(valor === opcao ? "" : opcao)}
          className="min-w-14 min-h-10 rounded-lg px-2 font-medium text-sm aria-pressed:bg-blue-600 aria-pressed:text-white focus-visible:ring-2 focus-visible:ring-blue-400">
          {opcao}
        </button>)}
    </div>
  </div>;
}

export function LenteSolar({ tipo, polarizado, mudar, classe }: {
  tipo?: string; polarizado?: string; classe?: string;
  mudar: (p: { tipoLente?: string; polarizado?: string }) => void;
}) {
  return <section aria-label="Lente solar" className={"space-y-3 min-w-0 border p-3 " +
    (classe ? "rounded-2xl border-blue-400/30 bg-blue-950/25" : "rounded-lg")}>
    <h3 className="flex items-center gap-2 font-semibold"><Sun size={18} aria-hidden className="text-amber-500"/>Lente solar</h3>
    <label className="block text-sm font-medium">Cor da lente
      <select className={classe || manual} aria-label="Cor da lente" value={tipo || ""}
        onChange={e => mudar({ tipoLente: e.target.value })}>
        <Opcoes lista={opcoesSolar} atual={tipo || ""}/>
      </select>
    </label>
    <Polarizacao foto={!!classe} valor={polarizado} mudar={v => mudar({ polarizado: v })}/>
  </section>;
}

export function DadosLenteClip({ lente, numero, mudar, classe }: {
  lente: LenteExtra; numero: number; mudar: (p: Partial<LenteExtra>) => void; classe?: string;
}) {
  return <>
    <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-2 text-sm">
      <label className="min-w-0">Tipo
        <select className={classe || manual} aria-label={"Tipo da lente " + numero} value={lente.tipo || ""}
          onChange={e => mudar({ tipo: e.target.value })}>
          <Opcoes lista={TIPOS_LENTE} atual={lente.tipo}/>
        </select>
      </label>
      <label className="min-w-0">Cor
        <select className={classe || manual} aria-label={"Cor da lente " + numero} value={lente.cor || ""}
          onChange={e => mudar({ cor: e.target.value })}>
          <Opcoes lista={coresClip} atual={lente.cor}/>
        </select>
      </label>
    </div>
    <Polarizacao foto={!!classe} numero={numero} valor={lente.polarizado} mudar={v => mudar({polarizado: v})}/>
  </>;
}
