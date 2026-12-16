import { Plus, X } from "lucide-react";
import type { DbProduct } from "@/hooks/useSupabaseData";
import "./CoresDaLente.css";

type Props = {
  itens: DbProduct[];
  corLida?: string;
  disponivel: (p: DbProduct) => number;
  selecionar: (p: DbProduct) => void;
  voltar: () => void;
};

export function CoresDaLente({ corLida, itens, disponivel, selecionar, voltar }: Props) {
  const modelo = itens[0].model || itens[0].referencia;
  const cores = itens
    .map(p => ({ p, saldo: disponivel(p) }))
    .filter(({ saldo }) => saldo > 0)
    .sort(({ p: a }, { p: b }) =>
      (a.classificacao || "").localeCompare(b.classificacao || "", "pt-BR", { numeric: true }),
    );

  return (
    <section aria-labelledby="modelo-lente" className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-zinc-950 text-white">
      <div className="cores-lente mx-auto">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold tracking-widest text-emerald-300">ESCOLHA A COR</p>
            <h2 id="modelo-lente" className="text-2xl font-bold">{modelo}</h2>
          </div>
          <button className="grid place-items-center h-11 w-11 rounded-full bg-white/10" aria-label="Voltar sem adicionar" onClick={voltar}>
            <X size={22} />
          </button>
        </div>
        {cores.length ? (
          <>
            <p className="text-sm text-zinc-300 mt-2 mb-3">
              {corLida ? "Cor lida " + corLida + ". Confira a haste." : "Cor não confirmada. Confira a haste."} Toque na cor para adicionar 1 unidade.
            </p>
            <ul className="grade-cores grid gap-2">
              {cores.map(({ p, saldo }) => (
                <li key={p.id} className="min-w-0">
                  <button
                    className="opcao-cor flex items-center w-full gap-3 pr-3 rounded-xl overflow-hidden text-left bg-zinc-900 border border-white/15 active:border-emerald-300 focus-visible:ring-2 focus-visible:ring-emerald-300"
                    onClick={() => selecionar(p)}
                    aria-label={"Adicionar " + modelo + " " + p.classificacao}
                    aria-describedby={"saldo-" + p.id}
                  >
                    {p.image_url ? (
                      <img className="foto-cor object-cover" src={p.image_url} alt="" />
                    ) : (
                      <span className="foto-cor grid place-items-center text-xs text-zinc-400 bg-zinc-800">Sem foto</span>
                    )}
                    <span className="flex-1 min-w-0">
                      <span className="block text-xl font-bold text-emerald-300 leading-6">{p.classificacao}</span>
                      {cores.some(o=>o.p.id!==p.id && o.p.classificacao===p.classificacao) && <small className="block break-all">{p.referencia} · {p.barcode || p.id}</small>}
                      {p.color && p.color !== p.classificacao && (
                        <span className="block text-sm leading-5 break-words">{p.color}</span>
                      )}
                    </span>
                    <span id={"saldo-" + p.id} className="text-xs text-zinc-300 text-right">
                      <span className="block text-base font-semibold leading-5 text-white">{saldo}</span>
                      em estoque
                    </span>
                    <span aria-hidden="true" className="grid place-items-center rounded-full bg-emerald-300 text-zinc-950 h-8 w-8 shrink-0">
                      <Plus size={19} strokeWidth={2.5} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="my-6" role="status">Nenhuma cor disponível no estoque para este modelo.</p>
        )}
        <button className="w-full mt-3 min-h-11 rounded-xl bg-white/10 font-semibold text-sm" onClick={voltar}>
          Cancelar e voltar à câmera
        </button>
      </div>
    </section>
  );
}
