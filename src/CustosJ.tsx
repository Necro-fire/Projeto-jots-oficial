import { useState } from "react";
import {
  dinheiro,
  valor,
  lote,
  faixas,
  type Faixa,
  resumo,
} from "./lib/precosJ";
import { type Ficha } from "./lib/cadastroFoto";

const botao =
  "rounded-xl px-3 min-h-11 text-sm font-semibold bg-zinc-800 aria-pressed:bg-white aria-pressed:text-black disabled:opacity-50";
const entrada =
  "w-full rounded-xl bg-zinc-950 p-3 text-base border border-zinc-700";
export default function CustosJ({
  lista,

  editando, revisar, gravar,
}: {
  lista: Ficha[];
  gravar:(ids:string[],linha:Faixa,custo:number)=>Promise<void>;

  editando: string; revisar?:(p:Ficha)=>void;
}) {
  const semLinha = lista.filter(p=>!p.faixa || !faixas.includes(p.faixa));
  const pendentes = lista.filter(p=>p.faixa && faixas.includes(p.faixa) && !p.custo);
  const [grupo, trocar] = useState<Faixa>(
    pendentes.find((p) => p.faixa)?.faixa || "Premium",
  );
  const [ids, marcar] = useState<string[]>([]);
  const [texto, digitar] = useState("");
  const [msg, avisar] = useState("");
  const [busy, esperar] = useState(false);

  const itens = pendentes.filter((p) => p.faixa === grupo);
  const custo = valor(texto);
  function limpar() {
    marcar([]);
    digitar("");

    avisar("");
  }
  async function aplicar() {
    if (busy || !custo || !ids.length) return;
    if (
      !window.confirm(
        "Aplicar " +
          dinheiro(custo) +
          " de custo por unidade a " +
          ids.length +
          " ficha(s) de " +
          grupo +
          "?",
      )
    )
      return;
    esperar(true);
    try {
      const novos = lote(lista, grupo, ids, custo);
      await gravar(ids,grupo,custo);

      limpar();
      avisar("Custo registrado em " + novos.length + " ficha(s).");
    } catch {
      avisar("Não foi possível salvar. Reabra a ficha e confira os valores.");
    } finally {
      esperar(false);
    }
  }
  return (
    <>
    {!!semLinha.length && <details className="rounded-2xl border border-red-400/40 bg-zinc-900 p-4 space-y-3 text-zinc-100">
      <summary className="cursor-pointer font-semibold text-red-300">Sem linha de venda · {semLinha.length}</summary>
      {semLinha.length>20 && <p>Mostrando as primeiras 20 pendências.</p>}
      {semLinha.slice(0,20).map(p=><div className="flex gap-3 items-center" key={p.id}>
        {p.frente && <img src={p.frente} alt="" className="size-14 shrink-0 rounded-lg object-contain"/>}
        <span className="min-w-0 flex-1 break-words">{p.model} · {p.classificacao}</span>
        {revisar && <button type="button" disabled={busy||editando===p.id}
          className="shrink-0 min-h-11 rounded-xl px-3 text-sm font-semibold text-white bg-red-700 hover:bg-red-800 focus-visible:outline focus-visible:outline-red-300 disabled:opacity-60"
          aria-label={`Definir linha de ${p.model} ${p.classificacao}`}
          onClick={()=>revisar(p)}>{editando===p.id?"Em edição":"Definir linha"}</button>}
      </div>)}
    </details>}
    {pendentes.length ? <details
      className="rounded-2xl bg-zinc-900 p-4"
      onToggle={(e) => {
        if (!e.currentTarget.open) limpar();
        else if (!itens.length && pendentes[0]?.faixa) trocar(pendentes[0].faixa);
      }}
    >
      <summary className="cursor-pointer text-red-300 font-semibold">
        Armações sem custo · {pendentes.length}
      </summary>
      <fieldset disabled={busy} className="mt-3 space-y-3 min-w-0 text-sm">
        <p className="text-zinc-300">
          Selecione as fichas para aplicar o custo unitário.
        </p>
        <div className="grid grid-cols-2 gap-2">
          {faixas.map((g) => (
            <button
              type="button"
              className={botao + (pendentes.some(p=>p.faixa===g) ? " ring-2 ring-red-400" : "")}
              key={g}
              aria-pressed={grupo === g}
              onClick={() => {
                limpar();
                trocar(g);
              }}
            >
              {g} · {pendentes.filter((p) => p.faixa === g).length}
            </button>
          ))}
        </div>
        <p>{resumo(grupo)}</p>
        {itens.length ? (
          <>
            <button
              type="button"
              className={botao}
              onClick={() =>
                marcar(
                  ids.length === itens.length ? [] : itens.map((p) => p.id),
                )
              }
            >
              {ids.length === itens.length
                ? "Desmarcar todas"
                : "Selecionar todas de " + grupo}
            </button>
            {itens.map((f) => (
              <label key={f.id} className="flex gap-3 items-center">
                <input
                  type="checkbox"
                  className="size-5 accent-emerald-300"
                  checked={ids.includes(f.id)}
                  onChange={(e) =>
                    marcar(
                      e.target.checked
                        ? [...ids, f.id]
                        : ids.filter((id) => id !== f.id),
                    )
                  }
                />
                <img
                  className="size-14 object-cover rounded-lg"
                  alt=""
                  src={f.frente}
                />
                {f.model} · {f.classificacao} · {f.qtd} un.
              </label>
            ))}
            <label className="block">
              Custo por unidade (R$)
              <input
                className={entrada + (ids.length && !custo ? " ring-2 ring-red-400" : "")}
                inputMode="decimal"
                placeholder="0,00"
                value={texto}
                onChange={(e) => digitar(e.target.value)}
              />
            </label>
            <button
              type="button"
              className={botao + " !bg-emerald-300 text-black w-full"}
              disabled={!custo || !ids.length || ids.includes(editando)}
              onClick={() => aplicar()}
            >
              Aplicar custo em {ids.length} ficha(s)
            </button>
            {ids.includes(editando) && (
              <p>Finalize a edição da ficha antes de aplicar o custo.</p>
            )}
          </>
        ) : (
          <p>Nenhum custo pendente em {grupo}.</p>
        )}
        <p role="status" className="text-emerald-200">
          {msg}
        </p>
      </fieldset>
    </details> : <p role="status" className="text-sm text-emerald-200">{msg || (semLinha.length?"Nenhum custo pendente nas linhas definidas.":"Custos em dia")}</p>}
    </>
  );
}
