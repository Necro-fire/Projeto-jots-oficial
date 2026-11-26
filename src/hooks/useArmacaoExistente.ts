import { useCallback, useEffect, useRef } from "react";
import { buscarArmacoes, normalizarChaveArmacao, type ArmacaoCadastrada } from "@/lib/armacaoExistente";

/**
 * Como a combinação foi confirmada:
 * - "enter": Enter no campo (repetir os mesmos valores consulta de novo);
 * - "auto": saída do campo ou escolha em uma lista (ignora o que já foi confirmado).
 */
export type OrigemConfirmacao = "enter" | "auto";

export interface PedidoArmacao {
  codigo: string;
  classificacao: string;
  /** Filial pedida: um id, "all" (Todas as Filiais) ou "" (ainda não escolhida). */
  filial: string;
}

interface Opcoes {
  /** Recebe só a resposta da consulta mais recente. Lista vazia significa "não cadastrada". */
  onResultado: (armacoes: ArmacaoCadastrada[], pedido: PedidoArmacao) => void;
  onErro: (erro: unknown) => void;
}

/** Controla as consultas: uma por confirmação, sem aproveitar respostas atrasadas. */
export function useArmacaoExistente(opcoes: Opcoes) {
  const opcoesRef = useRef(opcoes);
  opcoesRef.current = opcoes; // a resposta é aplicada sobre o formulário como ele estiver quando chegar
  const sequencia = useRef(0);
  const chavePendente = useRef<string | null>(null);
  const ultimaConfirmada = useRef<string | null>(null);

  /** Descarta a consulta em andamento e libera uma nova confirmação dos mesmos valores. */
  const reiniciar = useCallback(() => {
    sequencia.current += 1;
    chavePendente.current = null;
    ultimaConfirmada.current = null;
  }, []);

  const confirmar = useCallback(
    async (pedido: PedidoArmacao, origem: OrigemConfirmacao) => {
      const { codigo, classificacao, filial } = pedido;
      if (!codigo.trim() || !classificacao.trim()) return;

      const chave = JSON.stringify([normalizarChaveArmacao(codigo), normalizarChaveArmacao(classificacao), filial]);
      if (chavePendente.current === chave) return;
      if (origem === "auto" && ultimaConfirmada.current === chave) return;

      const numero = ++sequencia.current;
      chavePendente.current = chave;
      ultimaConfirmada.current = chave;

      try {
        const armacoes = await buscarArmacoes({
          codigo,
          classificacao,
          filialId: filial && filial !== "all" ? filial : null,
        });
        if (numero !== sequencia.current) return;
        chavePendente.current = null;
        opcoesRef.current.onResultado(armacoes, pedido);
      } catch (erro) {
        if (numero !== sequencia.current) return;
        chavePendente.current = null;
        opcoesRef.current.onErro(erro);
      }
    },
    [],
  );

  useEffect(() => reiniciar, [reiniciar]);

  return { confirmar, reiniciar };
}
