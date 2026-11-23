# Plano — 6 melhorias (descontos, ordenação, produtos, consignados, filial)

> Status: **planejamento aprovado nas respostas abaixo; nada implementado, nada commitado.**
> Nenhuma das 6 mudanças exige migração de banco (só código do front).

## Decisões do usuário

| # | Decisão |
|---|---------|
| 1 | Descontos **acumulam no mesmo item**, em sequência: percentuais primeiro (maior % antes), depois valores fixos. Nunca abaixo de R$ 0. |
| 2 | Ordenação fica nos **filtros da página Produtos**. |
| 3 | Altura da lente sai **só da tela**. A coluna `altura_lente` continua no banco. |
| 4 | Ponte "Normal" por padrão em **Receituário, Solar e Clip-on**. Produtos antigos sem ponte não são alterados. |
| 5 | Remover os dois gráficos dos consignados. |
| 6 | Dica ao **passar o mouse** sobre o seletor de filial: nome, "sua filial", nome fantasia, cidade/UF e endereço. **Sem comportamento no toque.** |

## 1. Múltipla escolha de descontos

Arquivos: [DiscountRuleDialog.tsx](../src/components/pdv/DiscountRuleDialog.tsx), [PDV.tsx](../src/pages/PDV.tsx) (linhas ~181-280, 789-850, 1109-1115).

- **Diálogo**: trocar `RadioGroup` por `Checkbox`. Passa a devolver `rules[]` marcadas. Texto: "Selecione quais deseja aplicar". Botão "Aplicar" desabilitado sem seleção; "Sem desconto" continua. Abrir já marcando todas se o usuário preferir (a definir na implementação: padrão = nenhuma marcada, igual ao comportamento atual com 2+ regras).
- **`discountAllocation`** (PDV.tsx:240): hoje usa um `claimed` que dá a cada item só a primeira regra. Remover o `claimed`. Para cada item, aplicar as regras marcadas que casam, nesta ordem: percentuais (maior % → menor), depois fixos. Arredondar a centavos a cada passo. Piso em 0.
  - Ex.: R$ 100, -10% e -R$ 5 → R$ 90 → R$ 85.
- **Rótulo**: `ruleLabel` vira a lista dos descontos aplicados ao item (ex.: "Atacado -10% + -R$ 5,00"); ajustar o agrupamento por produto em PDV.tsx:808-850, que hoje guarda um único rótulo.
- **`rulesHaveConflict`** (PDV.tsx:206): o conceito de conflito (itens disputados entre regras) deixa de existir. Remover o cálculo e a prop `hasConflict` do diálogo (hoje o diálogo nem usa).
- **Regra de quantidade mínima** continua por regra: uma regra só entra em `applicableRules` se o carrinho tem itens suficientes que casam com ela, e vale para todos os itens que casam.
- Venda gravada **não muda**: `unit_price` já sai com desconto e `preco_tabela` guarda o valor de tabela (nota fiscal e histórico continuam coerentes).
- **Testes**: extrair a conta para uma função pura (ex.: `src/lib/descontoAtacado.ts`) e cobrir com vitest: 1 regra, 2 regras (% + fixo), 2 percentuais, piso zero, regras que casam com produtos diferentes, regras não marcadas.

## 2. Ordenação de produtos

Arquivos: [productFilterLogic.ts](../src/lib/productFilterLogic.ts), [ProductFilters.tsx](../src/components/ProductFilters.tsx), [Produtos.tsx](../src/pages/Produtos.tsx).

- Novo campo `ordenacao: "alfabetica" | "recentes"` no estado dos filtros (padrão `alfabetica`, que é a ordem atual: o servidor já entrega por `model`).
- `applyProductFilters` aplica a ordenação no fim:
  - `alfabetica`: `localeCompare(..., "pt-BR", { numeric: true })` pelo nome exibido (`normalizeProductModelName(model) || referencia`), desempate por `id`.
  - `recentes`: `created_at` decrescente, desempate por `id`. `DbProduct` já tem `created_at`.
- UI: `Select` "Ordenar por" (A–Z / Mais recentes) no painel de filtros. A ordenação **não conta** como filtro ativo: não vira chip e não entra na contagem.
- "Limpar filtros" não zera a ordenação.
- Persistir a escolha em `localStorage` (com `try/catch`), restaurada ao abrir a página.
- Efeito colateral a verificar: `useProgressiveList` reinicia ao mudar a ordenação (incluir `ordenacao` nas dependências).
- **Testes**: A–Z com acentos e números, mais recentes, empate.

## 3. Remover altura da lente

Arquivos: [ProductFormDialog.tsx](../src/components/ProductFormDialog.tsx), [ProductFilters.tsx](../src/components/ProductFilters.tsx), [productFilterLogic.ts](../src/lib/productFilterLogic.ts), [productConstants.ts](../src/data/productConstants.ts), [productHash.ts](../src/lib/productHash.ts).

- Formulário: remover estado `alturaLente`, o campo "Altura da Lente" e o `MEDIDAS_ALTURA_LENTE` (a grade de medidas fica com 3 campos; ajustar o layout 2 colunas).
- Filtro: remover `filterAlturaLente` (tipo, estado inicial, lista de chaves, rótulo, opções e `MultiSelectFilter`) e a condição em `applyProductFilters`. Filtro salvo em `localStorage` com a chave antiga deve ser ignorado sem erro.
- **Cuidado com duplicidade** (índice único `idx_produtos_hash_filial` em `hash_produto, filial_id`):
  - Manter no hash o segmento da altura, mas **fixo em `0`** para produto novo. Assim o formato continua igual ao de produtos antigos com altura 0 e a detecção de duplicado continua valendo para eles.
  - Ao **editar** produto antigo que tem altura > 0, usar a altura gravada (`product.altura_lente`) no hash e **não sobrescrever** a coluna. Do contrário o hash mudaria sem querer.
  - Produto novo grava `altura_lente: 0`.
- `types.ts` e `DbProduct` não mudam (a coluna existe).
- **Testes**: hash de produto novo = hash de um antigo com altura 0; edição de produto com altura 55 preserva hash e valor.

## 4. Ponte "Normal" por padrão

Arquivo: [ProductFormDialog.tsx](../src/components/ProductFormDialog.tsx) (estado linha ~103, reset ~232, carga ~178, campo ~803).

- Valor inicial do estado e do reset do formulário: `"Normal"` (existe em `PONTES_ARMACAO`).
- Ao **editar**, continua carregando o valor gravado; se vier vazio, mantém vazio (não preenche sozinho).
- Acessório continua gravando `ponte_armacao: ""` (já é assim, linha ~487).
- O usuário pode trocar no `Select` normalmente.
- Sem script SQL para produtos antigos.
- Ao duplicar/criar em sequência (se existir "salvar e novo"), o reset volta para "Normal".

## 5. Remover gráficos dos consignados

Arquivos: [ConsignadoDashboard.tsx](../src/components/consignados/ConsignadoDashboard.tsx), [ProdutosConsignados.tsx](../src/pages/ProdutosConsignados.tsx).

- Remover o bloco "Charts" (pizza "Distribuição por Status" e barras "Quantidade de Itens por Categoria"), `pieData`, `barData`, `COLORS`, `renderPieLabel` e os imports do `recharts`.
- **Manter** os 4 cartões de métricas (Em Consignação, Vendidos, Devolvidos, Trocados) e o `trocadosCount`, que alimenta o cartão "Trocados".
- Ajustar o comentário "Fetch trocas count for chart" em ProdutosConsignados.tsx:69.
- `recharts` continua no projeto (Dashboard usa).

## 6. Identificação da filial (dica ao passar o mouse)

Arquivo: [FilialSelector.tsx](../src/components/FilialSelector.tsx) + hook de empresas ([useEmpresas.ts](../src/hooks/useEmpresas.ts)).

- Envolver cada botão do seletor em `Tooltip` (`TooltipProvider` já existe em App.tsx). Só desktop; no toque nada muda.
- Conteúdo da dica, por botão sobre o qual o mouse está:
  - Linha 1: nome da filial ("Filial 2"). Para "Todas": "Todas as filiais".
  - Linha 2: situação — "Você está operando nesta filial" (se for a selecionada/restrita) ou "Clique para ver esta filial".
  - Linhas 3+ (só filial real): nome fantasia da empresa vinculada (`empresas.filial_id`), cidade/UF e endereço (endereço, número, bairro). Campos vazios são omitidos; sem empresa vinculada, mostra só as linhas 1 e 2.
- Dados: `empresas` tem leitura liberada a todo usuário autenticado (policy `auth_read_empresas`), então funciona para funcionário não-admin. Reutilizar o cache do `useEmpresas` (sem nova consulta por tela).
- Usuário restrito a uma filial: continua sem poder trocar; a dica mostra "Sua filial".
- Aparece em todas as telas que usam o seletor (Produtos, PDV, Estoque, Vendas, Caixa etc.), porque o componente é compartilhado.

## Ordem de implementação sugerida

1. Itens 5, 4 e 3 (pequenos, isolados).
2. Item 2 (ordenação) + testes.
3. Item 6 (dica da filial).
4. Item 1 (descontos): maior risco, por mexer em preço de venda. Função pura + testes antes de mexer no PDV.

## Verificação

- `npm run test` (vitest) e `npm run build`/`tsc` sem erros novos.
- Conferência manual no navegador: cadastrar armação (ponte já em "Normal"), editar produto antigo com altura, trocar ordenação, passar mouse nas filiais (admin e funcionário restrito), carrinho com 2 regras marcadas no PDV, tela de consignados sem gráficos.
- Nenhum commit nem push; o usuário envia ao GitHub (deploy automático na Hostinger).

## Pontos em aberto (baixo risco, resolvo na implementação se não houver objeção)

- No diálogo de descontos, abrir com **nenhuma** regra marcada (igual hoje, quando há 2+ regras).
- Salvar a ordenação escolhida no navegador do usuário (não no banco).
