import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface Props {
  produto: string;
  /** Acréscimo por unidade cadastrado no produto. */
  acrescimo: number;
  /** Unidades deste produto na sacola. */
  total: number;
  /** Quantas delas saem personalizadas. */
  quantidade: number;
  /** Preço de cada unidade comum e de cada personalizada, já com desconto. */
  precoComum: number;
  precoPersonalizado: number;
  /** A linha tem desconto de atacado, que incide sobre o valor já com o acréscimo. */
  comDesconto: boolean;
  onChange: (quantidade: number) => void;
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Na sacola do PDV: quantas unidades saem personalizadas, com o acréscimo mostrado à parte. */
export function OpcaoPersonalizado({
  produto, acrescimo, total, quantidade, precoComum, precoPersonalizado, comDesconto, onChange,
}: Props) {
  const valor = `+ R$ ${acrescimo.toFixed(2).replace(".",",")}/un.`;
  const comuns = total - quantidade;
  return (
    <div className="mt-1 space-y-0.5">
      <p className="text-caption">Personalizados:</p>
      {/* Sem quebra de linha: o número, o "de N" e o botão ficam sempre juntos. */}
      <div className="flex items-center gap-1.5 whitespace-nowrap text-caption">
        <Input
          inputMode="numeric"
          aria-label={`Quantidade personalizada de ${produto}`}
          // Vazio no lugar de zero: dá para apagar e digitar outro número.
          value={quantidade || ""}
          placeholder="0"
          onFocus={(e) => e.target.select()}
          onChange={(e) => onChange(Math.min(total, Number(e.target.value.replace(/\D/g, ""))))}
          className="h-7 w-14 px-1 text-center text-caption md:text-caption font-semibold tabular-nums border-primary"
        />
        <span className="tabular-nums">de {total}</span>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-7 px-2 text-caption"
          disabled={quantidade === total}
          onClick={() => onChange(total)}
        >
          Todos
        </Button>
      </div>
      {quantidade === 0 ? (
        <p className="text-caption text-muted-foreground tabular-nums">Personalização: {valor}</p>
      ) : (
        <div className="text-caption tabular-nums">
          {comuns > 0 && <p>{plural(comuns, "comum", "comuns")} × R$ {precoComum.toFixed(2).replace(".",",")}</p>}
          <p>{plural(quantidade, "personalizado", "personalizados")} × R$ {precoPersonalizado.toFixed(2).replace(".",",")}</p>
          <p className="font-medium text-primary">
            Personalização: {valor}{comDesconto ? " (antes do desconto)" : ""}
          </p>
        </div>
      )}
    </div>
  );
}
