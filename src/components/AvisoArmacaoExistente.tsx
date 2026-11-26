import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ArmacaoCadastrada } from "@/lib/armacaoExistente";

/** Situação do cadastro em relação a uma armação que já existe no sistema. */
export type SituacaoArmacao =
  | { tipo: "nova" }
  /** O formulário foi preenchido com o produto e passa a salvar nele. */
  | { tipo: "existente"; produto: ArmacaoCadastrada }
  /** "Todas as Filiais": falta escolher qual registro editar. */
  | { tipo: "escolha"; opcoes: ArmacaoCadastrada[]; anterior: ArmacaoCadastrada | null }
  /** A nova combinação não existe: falta decidir se os dados da peça anterior ficam. */
  | { tipo: "pergunta"; anterior: ArmacaoCadastrada };

interface Props {
  situacao: SituacaoArmacao;
  nomeFilial: (filialId: string) => string;
  podeEditar: boolean;
  /** Código, classificação ou filial foram alterados e ainda não confirmados. */
  naoConfirmado: boolean;
  /** Preenchido no cadastro aberto por uma compra. */
  quantidadeCompra?: number;
  onEscolher: (produto: ArmacaoCadastrada) => void;
  onManter: () => void;
  onDescartar: () => void;
}

const identificacao = (p: ArmacaoCadastrada) => `${p.referencia} (${p.classificacao})`;

export function AvisoArmacaoExistente({
  situacao, nomeFilial, podeEditar, naoConfirmado, quantidadeCompra, onEscolher, onManter, onDescartar,
}: Props) {
  if (situacao.tipo === "nova") return null;

  if (situacao.tipo === "pergunta") {
    return (
      <div role="alert" className="sticky -top-6 z-20 rounded-lg border-2 border-amber-500 bg-amber-50 p-3 text-amber-950 shadow-md">
        <p className="text-sm font-semibold">Esta combinação não está cadastrada.</p>
        <p className="text-caption mt-1">
          Deseja manter os campos preenchidos com os dados da peça anterior, {identificacao(situacao.anterior)}?
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button type="button" size="sm" onClick={onManter}>Manter os dados</Button>
          {/* Cores fixas: o quadro é claro nos dois temas, e as cores do tema escuro sumiriam nele. */}
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="border-2 border-amber-900 bg-white text-amber-950 hover:bg-amber-200 hover:text-amber-950"
            onClick={onDescartar}
          >
            Não manter
          </Button>
        </div>
      </div>
    );
  }

  let detalhe: string;
  if (situacao.tipo === "escolha") {
    detalhe = "Escolha em qual filial deseja editar:";
  } else if (naoConfirmado) {
    detalhe = "Você alterou o código ou a classificação. Aperte Enter ou saia do campo para consultar.";
  } else if (!podeEditar) {
    detalhe = "Seu usuário não tem permissão para editar produtos: os dados são somente para consulta.";
  } else {
    detalhe = "Os campos foram preenchidos. O que você salvar altera este produto; nada novo é criado.";
  }

  return (
    <div role="alert" className="sticky -top-6 z-20 rounded-lg bg-red-600 p-3 text-white shadow-md">
      <p className="flex items-center gap-2 text-sm font-bold uppercase">
        <AlertTriangle className="h-5 w-5 shrink-0" />
        Produto já cadastrado
        {situacao.tipo === "existente" && ` — ${nomeFilial(situacao.produto.filial_id)}`}
      </p>
      <p className="text-caption mt-1">{detalhe}</p>

      {situacao.tipo === "existente" && !naoConfirmado && quantidadeCompra !== undefined && (
        <p className="text-caption mt-1 font-semibold">
          Quantidade já somada: {Number(situacao.produto.stock) || 0} em estoque + {quantidadeCompra} desta compra.
        </p>
      )}

      {situacao.tipo === "escolha" && (
        <div className="mt-2 flex flex-wrap gap-2">
          {situacao.opcoes.map((p) => (
            <Button
              key={p.id}
              type="button"
              size="sm"
              variant="secondary"
              className="bg-white text-red-700 hover:bg-red-100"
              onClick={() => onEscolher(p)}
            >
              Editar na {nomeFilial(p.filial_id)}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
