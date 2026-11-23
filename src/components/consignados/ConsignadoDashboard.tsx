import { useMemo } from "react";
import { Package, ShoppingCart, RotateCcw, ArrowLeftRight } from "lucide-react";
import type { Consignado } from "@/hooks/useConsignados";

interface Props {
  items: Consignado[];
  trocadosCount?: number;
}

export function ConsignadoDashboard({ items, trocadosCount = 0 }: Props) {
  const counts = useMemo(() => ({
    consignados: items.filter(i => i.status === "consignado").length,
    vendidos: items.filter(i => i.status === "vendido").length,
    devolvidos: items.filter(i => i.status === "devolvido").length,
  }), [items]);

  const metrics = [
    { label: "Em Consignação", value: counts.consignados, icon: Package, color: "text-amber-500", bgColor: "bg-amber-500/10" },
    { label: "Vendidos", value: counts.vendidos, icon: ShoppingCart, color: "text-emerald-500", bgColor: "bg-emerald-500/10" },
    { label: "Devolvidos", value: counts.devolvidos, icon: RotateCcw, color: "text-blue-500", bgColor: "bg-blue-500/10" },
    { label: "Trocados", value: trocadosCount, icon: ArrowLeftRight, color: "text-orange-500", bgColor: "bg-orange-500/10" },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {metrics.map(m => (
          <div key={m.label} className="rounded-lg border bg-card p-3">
            <div className="flex items-center gap-2 mb-1">
              <div className={`p-1.5 rounded-md ${m.bgColor}`}>
                <m.icon className={`h-3.5 w-3.5 ${m.color}`} />
              </div>
              <span className="text-xs text-muted-foreground">{m.label}</span>
            </div>
            <p className="text-lg font-semibold">{m.value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
