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
  onConfirm: (selectedRules: DescontoAtacado[]) => void;
}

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
  const discount = rule.tipo_valor === "percentual"
    ? `-${rule.valor_desconto}%`
    : `-R$ ${rule.valor_desconto.toFixed(2)}`;
  return `${type} (mín. ${rule.quantidade_minima} un.) → ${discount}`;
}

export function DiscountRuleDialog({ open, onOpenChange, rules, onConfirm }: DiscountRuleDialogProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      setSelectedIds(rules.length === 1 ? [rules[0].id] : []);
    }
  }, [open, rules]);

  const toggle = (id: string, checked: boolean) =>
    setSelectedIds(prev => (checked ? [...prev.filter(x => x !== id), id] : prev.filter(x => x !== id)));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Descontos disponíveis</DialogTitle>
          <DialogDescription>
            Foram identificadas {rules.length} regras de desconto aplicáveis. Marque uma ou mais para aplicar.
            Se mais de uma valer para o mesmo produto, os descontos se acumulam (percentuais primeiro, depois valores fixos).
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 max-h-[50vh] overflow-y-auto">
          {rules.map(rule => (
            <label
              key={rule.id}
              htmlFor={`desconto-${rule.id}`}
              className="flex items-start gap-3 p-3 rounded-lg border cursor-pointer hover:bg-secondary/50 transition-colors"
            >
              <Checkbox
                id={`desconto-${rule.id}`}
                checked={selectedIds.includes(rule.id)}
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
            </label>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Sem desconto
          </Button>
          <Button
            onClick={() => {
              onConfirm(rules.filter(r => selectedIds.includes(r.id)));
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
