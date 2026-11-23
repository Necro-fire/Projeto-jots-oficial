# Plano: copiar os produtos da Filial 2 para a Filial 1

**Status:** planejado, NADA foi executado nem gravado no banco.
**Regra do pedido:** produto que já existe na Filial 1 não é alterado. Produto que não existe é criado na Filial 1 com **0 unidades**.

## 1. Como o sistema modela isso (verificado no código e no banco)

- Não existe "um produto em várias filiais". Cada filial tem a **sua própria linha** em `produtos` (coluna `filial_id`). O mesmo óculos na Filial 1 e na Filial 2 são duas linhas, com `id`, `code` e `barcode` diferentes.
- O saldo fica em `estoque` (uma linha por produto x filial, `UNIQUE(produto_id, filial_id)`). `produtos.stock` é derivado por trigger (soma do `estoque`).
- Cadastrar o mesmo produto em outra filial é o que o botão "Todas as filiais" do cadastro já faz (`salvar_produto` com `_filiais`): gera `code` e `barcode` novos e cria a linha de `estoque`.

## 2. O que significa "já está na Filial 1"

O banco e o formulário usam estas regras de duplicidade, e o plano usa as mesmas:

| Tipo | Chave de identidade (por filial) | Onde é garantida |
|---|---|---|
| Óculos/armação (`is_acessorio = false`) | `referencia` + `classificacao` | índice único `produtos_referencia_classificacao_filial_unique` |
| Acessório | `hash_produto` | índice único `idx_produtos_hash_filial` |
| Qualquer um | `hash_produto` (se não vazio) | `idx_produtos_hash_filial` |

Um produto da Filial 2 é **ignorado** se bater em qualquer uma das chaves acima com algum produto da Filial 1. Isso respeita o pedido e também evita violar os índices únicos (se só olhássemos uma chave, o INSERT poderia falhar).

## 3. Números atuais (consulta somente leitura no banco `khwrturfqjouosyxupdu`, 2026-11-05)

| Item | Qtde |
|---|---|
| Produtos na Filial 1 | 169 |
| Produtos na Filial 2 | 2.458 (72 acessórios, 4 não ativos, 0 sem hash) |
| **Já existem na Filial 1 (serão ignorados)** | **33** |
| Inativos da Filial 2 (não copiados) | 4 |
| **Serão criados na Filial 1 com 0 unidades (sem os inativos)** | **2.421** (reconferido em 2026-11-05) |

A sequência `produto_code_seq` está em 2688, igual ao maior código existente, então os códigos novos (PROD-002689 em diante) não colidem. Onde o texto abaixo diz 2.425 e 2.594, leia 2.421 e 2.590.

Os 33 ignorados casam por `referencia` + `classificacao`, mas têm `hash_produto` diferente (alguma característica diverge, como medida, cor ou material). Pela regra, ficam intocados. O script lista esses 33 no relatório para você conferir.

## 4. O que será copiado e o que será gerado

- **Copiado igual da Filial 2:** todas as colunas descritivas e de preço (`referencia`, `model`, `classificacao`, `category`, `retail_price`, `wholesale_price`, `custo`, `description`, `image_url`, medidas, cores, materiais, `ncm`, `hash_produto`, campos de acessório, `status` etc.). A cópia é feita linha a linha, sem listar colunas à mão, então novas colunas do schema entram sozinhas.
- **Gerado novo:** `id`, `code` (`PROD-xxxxxx`) e `barcode` (pela sequência `produto_code_seq`, igual ao `generate_product_codes()`), `created_at`.
- **Forçado:** `filial_id = '1'`, `stock = 0`.
- **Estoque:** uma linha em `estoque` por produto novo, `filial_id = '1'`, `quantidade = 0`. A linha existe de propósito, para o produto aparecer nas listas de estoque da Filial 1 como "zerado".
- **Não mexe:** produtos da Filial 1 (nenhum UPDATE), estoque e produtos da Filial 2, Filial 3, vendas, caixa.
- Como a quantidade é 0, o trigger de movimentação não grava histórico (só grava quando o saldo muda), então `estoque_movimentacoes` não recebe lixo.
- `image_url` é reaproveitada (mesma URL pública); não se duplica arquivo no Storage.

## 5. Decisões que dependem de você

1. **Produtos inativos da Filial 2 (`status = 'inativo'`, os 4 escondidos de Produtos/Estoque/PDV): DECIDIDO em 2026-11-05, não copiar.** O número de produtos a criar na seção 3 precisa ser reconferido sem eles.
2. **Os 33 existentes com `hash_produto` diferente:** manter intocados como o pedido diz (recomendado) e só listar no relatório.
3. **Execução:** o script está em `.JOTS/copiar-produtos-filial2-para-filial1.sql`, com `c_ensaio := true`. Primeiro roda o ensaio; só depois de o relatório ser conferido e o backup confirmado troca para `false` e grava de verdade.

## 6. Etapas

**Etapa 0: segurança (antes de qualquer escrita)**
- Fazer backup do banco pelo painel do Supabase (ou conferir o ponto de restauração recente).
- Reconferir os números da seção 3 imediatamente antes de rodar, porque alguém pode cadastrar produtos nesse meio-tempo.

**Etapa 1: ensaio (sem gravar)**
- Rodar o mesmo script com `ROLLBACK` no fim. Ele devolve: quantos seriam criados, lista dos 33 ignorados, e checagens de consistência (seção 7). Não altera nada.

**Etapa 2: execução real (uma única transação)**
1. Montar a lista dos produtos da Filial 2 que não casam com nenhum da Filial 1 (anti-join pelas chaves da seção 2).
2. Para cada um, reservar um número de `produto_code_seq`; gerar `id`, `code`, `barcode`.
3. `INSERT INTO produtos` copiando a linha de origem com `filial_id='1'`, `stock=0` e os valores novos.
4. `INSERT INTO estoque (produto_id, filial_id, quantidade)` com `'1'` e `0` para cada novo.
5. Rodar as checagens da seção 7; se qualquer uma falhar, `ROLLBACK`; senão `COMMIT`.
6. Imprimir o `created_at` comum a todas as linhas criadas (todas na mesma transação, então têm o mesmo `now()`). Ele é a "etiqueta" para desfazer.

Observação técnica: o script roda como administrador do banco (SQL), não pelo app. A RPC `salvar_produto` exige usuário logado (`auth.uid()`) e permissão, e é pensada para um produto por vez, então não serve para 2.425 linhas em lote. A execução via CLI (`npx supabase db query --linked`) pede confirmação explícita (`--yes`), e eu só rodo com a sua autorização.

## 7. Verificações pós-execução

- Produtos na Filial 1 = 169 + 2.425 = **2.594**.
- Os 169 produtos antigos da Filial 1 estão idênticos (comparar um hash das linhas antes/depois).
- Todos os criados têm `stock = 0` e exatamente uma linha em `estoque` com `quantidade = 0`.
- Nenhuma violação dos índices únicos; `code` e `barcode` sem repetição.
- Filial 2 e Filial 3 sem nenhuma alteração (contagens iguais).
- Na tela: Produtos e Estoque da Filial 1 mostram os novos itens zerados; busca por código de barras funciona; PDV não vende item com saldo 0 (a baixa de estoque já bloqueia saldo insuficiente).

## 8. Como desfazer, se precisar

```sql
DELETE FROM public.produtos
WHERE filial_id = '1' AND created_at = '<created_at impresso na execução>';
-- estoque dessas linhas some junto (ON DELETE CASCADE)
```
Só é seguro enquanto esses produtos não tiverem venda, compra ou consignado. Por isso o desfazer deve ser feito logo após a conferência, antes de a Filial 1 usar os itens. Depois que houver movimento, o caminho é inativar, não apagar.

## 9. Riscos e cuidados

- **Escala:** 2.425 produtos novos fazem a lista da Filial 1 pular de 169 para 2.594 itens. As telas já carregam de forma progressiva (otimização de desempenho recente), mas vale olhar o PDV e o Estoque depois.
- **Sequência de códigos:** consome 2.425 números de `produto_code_seq` e `PROD-` avança nesse tanto (sem problema, só fica um salto).
- **Concorrência:** se alguém cadastrar produto na Filial 1 durante a execução, a transação pode falhar por índice único; nesse caso nada é gravado e se repete a Etapa 1.
- **Banco de produção:** o banco `khwrturfqjouosyxupdu` é marcado como `production` pela CLI. Por isso o ensaio e o backup vêm antes.
- **Git:** este arquivo e o script ficam só no seu computador; nada vai ao GitHub sem você enviar.
