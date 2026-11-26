import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { useState, useEffect } from "react";
import type { DescontoAtacado } from "@/hooks/useDescontosAtacado";

interface DiscountRuleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rules: DescontoAtacado[];
  /** Descontos já aplicados, na ordem; a janela reabre com eles marcados. */
  selected: DescontoAtacado[];
  /** Recebe os descontos na ordem em que foram marcados (lista vazia = sem desconto). */
  onConfirm: (selectedRules: DescontoAtacado[]) => void;
}

const valorDaRegra = (rule: DescontoAtacado) =>
  rule.tipo_valor === "percentual" ? `-${rule.valor_desconto}%` : `-R$ ${rule.valor_desconto.toFixed(2)}`;

function getRuleLabel(rule: DescontoAtacado): string {
  const typeLabels: Record<string, string> = {
    todos: "Todos os produtos",
    todas_armacoes: "Todas as armações",
    todos_acessorios: "Todos os acessórios",
    armacao_especifica: `Armação: ${rule.categoria}`,
    acessorio_especifico: `Acessório: ${rule.categoria}`,
    produto: "Produto específico",
  };
  const type = typeLabels[rule.tipo_desconto] || rule.tipo_desconto;
  return `${type} (mín. ${rule.quantidade_minima} un.) → ${valorDaRegra(rule)}`;
}

export function DiscountRuleDialog({ open, onOpenChange, rules, selected, onConfirm }: DiscountRuleDialogProps) {
  /** A posição na lista é a ordem de aplicação. */
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    const jaAplicados = selected.map(r => r.id).filter(id => rules.some(r => r.id === id));
    setSelectedIds(jaAplicados.length > 0 ? jaAplicados : rules.length === 1 ? [rules[0].id] : []);
    // `selected` fica de fora: só a abertura da janela (ou a troca das regras) recarrega as marcas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, rules]);

  const toggle = (id: string, checked: boolean) =>
    setSelectedIds(prev => (checked ? [...prev.filter(x => x !== id), id] : prev.filter(x => x !== id)));

  const naOrdem = selectedIds
    .map(id => rules.find(r => r.id === id))
    .filter((r): r is DescontoAtacado => !!r);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Descontos disponíveis</DialogTitle>
          <DialogDescription>
            Marque os descontos na ordem em que quer aplicar: o primeiro marcado é o 1º.
            Para mudar a ordem, desmarque e marque de novo.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 max-h-[50vh] overflow-y-auto">
          {rules.map(rule => {
            const posicao = selectedIds.indexOf(rule.id) + 1;
            return (
              <label
                key={rule.id}
                htmlFor={`desconto-${rule.id}`}
                className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer hover:bg-secondary/50 transition-colors ${posicao ? "border-primary" : ""}`}
              >
                <Checkbox
                  id={`desconto-${rule.id}`}
                  checked={posicao > 0}
                  onCheckedChange={(c) => toggle(rule.id, c === true)}
                  className="mt-0.5"
                />
                <div className="flex-1">
                  <Label htmlFor={`desconto-${rule.id}`} className="text-sm cursor-pointer">{getRuleLabel(rule)}</Label>
                  <div className="mt-1">
                    <Badge variant="secondary" className="text-[10px]">
                      {rule.quantidade_minima} produtos
                    </Badge>
                  </div>
                </div>
                {posicao > 0 && (
                  <Badge className="shrink-0 text-sm tabular-nums" aria-label={`Aplicado em ${posicao}º lugar`}>
                    {posicao}º
                  </Badge>
                )}
              </label>
            );
          })}
        </div>
        {naOrdem.length > 1 && (
          <p className="text-caption">
            <span className="text-muted-foreground">Ordem de aplicação: </span>
            <span className="font-medium tabular-nums">{naOrdem.map(valorDaRegra).join("  →  ")}</span>
          </p>
        )}
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              onConfirm([]);
              onOpenChange(false);
            }}
          >
            Sem desconto
          </Button>
          <Button
            onClick={() => {
              onConfirm(naOrdem);
              onOpenChange(false);
            }}
            disabled={selectedIds.length === 0}
          >
            Aplicar{selectedIds.length > 1 ? ` (${selectedIds.length})` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
