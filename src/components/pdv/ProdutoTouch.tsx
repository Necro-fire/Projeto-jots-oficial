import { useRef, useSyncExternalStore, type PointerEvent } from "react";
import { Eye, Plus, ShoppingBag } from "lucide-react";
import type { DbProduct } from "@/hooks/useSupabaseData";

const mobile = window.matchMedia("(max-width: 767px), (pointer: coarse)");
function observarTela(callback: () => void) {
  mobile.addEventListener("change", callback);
  return () => mobile.removeEventListener("change", callback);
}
export function useCatalogoTouch() {
  return useSyncExternalStore(observarTela, () => mobile.matches);
}

type Props = {
  product: DbProduct;
  quantidade: number;
  consignacao: boolean;
  onAdd: () => void;
  onRemove: () => void;
  onZoom: () => void;
};

export function ProdutoTouch({ product, quantidade, consignacao, onAdd, onRemove, onZoom }: Props) {
  const nome = [product.model || product.referencia, product.classificacao].filter(Boolean).join(" · ");
  const marcado = quantidade > 0;
  const saldo = Math.max(0, product.stock - quantidade);
  const gesto = useRef<{ x:number; y:number; id:number; rolou:boolean } | null>(null);
  const verificarMovimento = (event: PointerEvent) => {
    const inicio = gesto.current;
    if (inicio && event.pointerId === inicio.id &&
      Math.hypot(event.clientX - inicio.x, event.clientY - inicio.y) >= 9) inicio.rolou = true;
  };

  return (
    <div
      className={`relative min-w-0 rounded-xl p-2 select-none touch-manipulation transition-colors [content-visibility:auto] [contain-intrinsic-size:auto_200px] ${
        marcado ? "bg-emerald-900 ring-2 ring-inset ring-emerald-400" : "bg-card"
      }`}
      onPointerDownCapture={e => {
        gesto.current = { x:e.clientX, y:e.clientY, id:e.pointerId, rolou:!e.isPrimary };
      }}
      onPointerMoveCapture={verificarMovimento}
      onPointerUpCapture={verificarMovimento}
      onPointerCancelCapture={() => { if (gesto.current) gesto.current.rolou = true; }}
      onClickCapture={e => {
        // Safari pode sintetizar um clique ao fim de um gesto curto. Preserve teclado e leitor de tela.
        if (e.detail > 0 && gesto.current?.rolou) {
          e.preventDefault();
          e.stopPropagation();
        }
        gesto.current = null;
      }}
    >
      <div className="relative aspect-[3/2] overflow-hidden rounded-md bg-zinc-800">
        {product.image_url ?
          <img alt="" draggable={false} src={product.image_url} loading="lazy" decoding="async" className={product.id.startsWith("local-")?"h-full w-full object-contain":"h-full w-full object-cover"} />
          : <span className="absolute inset-0 grid place-items-center text-sm text-zinc-300">{product.referencia}</span>}
        {marcado && (
          <span aria-hidden="true" className="absolute left-1 top-1 flex min-h-8 items-center gap-1 rounded-full bg-emerald-300 px-2 text-base font-bold tabular-nums text-emerald-950 shadow-md">
            <ShoppingBag size={16} strokeWidth={2.4} />{quantidade}
          </span>
        )}
      </div>
      <p className="mt-2 truncate text-sm font-semibold text-white">{nome}</p>
      <button type="button" className="absolute inset-0 rounded-xl focus-visible:ring-2 focus-visible:ring-white"
        aria-pressed={marcado}
        aria-label={marcado ? `Remover ${nome} da sacola, ${quantidade} ${quantidade === 1 ? "unidade" : "unidades"}` : `Selecionar ${nome}`}
        onClick={marcado ? onRemove : onAdd} />
      {product.image_url && (
        <button type="button" className="absolute right-1 top-1 grid h-11 w-11 place-items-center rounded-full"
          aria-label={`Ampliar foto de ${nome}`} onClick={onZoom}>
          <span className="rounded-full bg-black/70 p-2 text-white"><Eye size={16}/></span>
        </button>
      )}
      <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-1">
        <button type="button" disabled={saldo <= 0} onClick={onAdd}
          className="relative flex min-h-11 min-w-12 items-center disabled:cursor-default"
          aria-label={`${saldo > 0 ? "Adicionar mais uma unidade de" : "Sem mais unidades de"} ${nome}, ${saldo} em estoque`}>
          <span className={`flex min-h-8 items-center justify-center gap-0.5 rounded-lg px-1.5 text-xs font-semibold tabular-nums ${
            !saldo ? "bg-black/30 text-emerald-100" : marcado ? "bg-emerald-200 text-emerald-950" : "bg-zinc-800 text-white"
          }`}>
            {saldo} un.{saldo > 0 && <Plus size={15} strokeWidth={2.5} aria-hidden="true" />}
          </span>
        </button>
        <span className={`text-sm font-medium tabular-nums ${consignacao ? "line-through text-zinc-300" : marcado ? "text-white" : "text-blue-300"}`}>
          {product.retail_price==null?"Sem preço":"R$ "+Number(product.retail_price).toFixed(2).replace(".",",")}
        </span>
      </div>
    </div>
  );
}
