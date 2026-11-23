-- Copia os produtos da Filial 2 para a Filial 1 (ver .JOTS/plano-copiar-produtos-filial2-para-filial1.md).
--  * produto da Filial 2 com status 'inativo' NÃO é copiado
--  * produto que já existe na Filial 1 (mesma referencia+classificacao, ou mesmo hash_produto) NÃO é tocado
--  * produto novo entra na Filial 1 com stock = 0 e uma linha de estoque com quantidade 0
--
-- Tudo roda dentro de UM bloco DO (uma transação): qualquer falha desfaz tudo.
-- c_ensaio = true  -> faz tudo, confere, e ABORTA no fim (nada fica gravado) mostrando o relatório.
-- c_ensaio = false -> grava de verdade.
-- c_marca identifica as linhas criadas (created_at fixo) para poder desfazer.

DO $$
DECLARE
  c_ensaio CONSTANT boolean := true;
  c_marca  CONSTANT timestamptz := '2026-11-05 00:00:00.123456+00';

  v_f1_antes    integer;
  v_f2_antes    integer;
  v_f3_antes    integer;
  v_hash_antes  text;
  v_criar       integer;
  v_criados     integer;
  v_estoque     integer;
  v_f1_depois   integer;
  v_f2_depois   integer;
  v_f3_depois   integer;
  v_hash_depois text;
  v_dup         integer;
  v_stock_ruim  integer;
  v_ignorados   text;
BEGIN
  IF EXISTS (SELECT 1 FROM public.produtos WHERE created_at = c_marca) THEN
    RAISE EXCEPTION 'Já existem produtos com a marca %: a cópia já foi feita?', c_marca;
  END IF;

  SELECT count(*) INTO v_f1_antes FROM public.produtos WHERE filial_id = '1';
  SELECT count(*) INTO v_f2_antes FROM public.produtos WHERE filial_id = '2';
  SELECT count(*) INTO v_f3_antes FROM public.produtos WHERE filial_id = '3';
  SELECT md5(COALESCE(string_agg(to_jsonb(p)::text, '|' ORDER BY p.id), '')) INTO v_hash_antes
  FROM public.produtos p WHERE p.filial_id = '1';

  -- Quem é copiado: ativo na Filial 2 e sem equivalente na Filial 1.
  CREATE TEMP TABLE _novos ON COMMIT DROP AS
  SELECT x.id AS origem_id,
         gen_random_uuid() AS novo_id,
         nextval('public.produto_code_seq') AS n
  FROM public.produtos x
  WHERE x.filial_id = '2'
    AND x.status <> 'inativo'
    AND NOT EXISTS (
      SELECT 1 FROM public.produtos y
      WHERE y.filial_id = '1'
        AND ( (NOT x.is_acessorio AND NOT y.is_acessorio
               AND y.referencia = x.referencia AND y.classificacao = x.classificacao)
              OR (x.hash_produto <> '' AND y.hash_produto = x.hash_produto) )
    )
  ORDER BY x.created_at, x.id;

  SELECT count(*) INTO v_criar FROM _novos;

  -- Ignorados por já existirem na Filial 1 (relatório).
  SELECT string_agg(x.referencia || ' / ' || x.classificacao, '; ' ORDER BY x.referencia)
    INTO v_ignorados
  FROM public.produtos x
  WHERE x.filial_id = '2' AND x.status <> 'inativo'
    AND x.id NOT IN (SELECT origem_id FROM _novos);

  -- Cópia linha a linha (todas as colunas), trocando só o que muda na Filial 1.
  INSERT INTO public.produtos
  SELECT (jsonb_populate_record(
            NULL::public.produtos,
            to_jsonb(p) || jsonb_build_object(
              'id',         n.novo_id,
              'filial_id',  '1',
              'stock',      0,
              'code',       'PROD-' || lpad(n.n::text, 6, '0'),
              'barcode',    '1' || lpad(n.n::text, 8, '0'),
              'created_at', c_marca)
          )).*
  FROM public.produtos p
  JOIN _novos n ON n.origem_id = p.id;
  GET DIAGNOSTICS v_criados = ROW_COUNT;

  -- Saldo zero em estoque (sem histórico: o trigger só grava quando o saldo muda).
  INSERT INTO public.estoque (produto_id, filial_id, quantidade)
  SELECT novo_id, '1', 0 FROM _novos;
  GET DIAGNOSTICS v_estoque = ROW_COUNT;

  -- Conferências ---------------------------------------------------------
  SELECT count(*) INTO v_f1_depois FROM public.produtos WHERE filial_id = '1';
  SELECT count(*) INTO v_f2_depois FROM public.produtos WHERE filial_id = '2';
  SELECT count(*) INTO v_f3_depois FROM public.produtos WHERE filial_id = '3';
  SELECT md5(COALESCE(string_agg(to_jsonb(p)::text, '|' ORDER BY p.id), '')) INTO v_hash_depois
  FROM public.produtos p WHERE p.filial_id = '1' AND p.created_at <> c_marca;

  SELECT count(*) INTO v_dup
  FROM public.produtos a
  JOIN public.produtos b ON b.id <> a.id AND (b.code = a.code OR (a.barcode <> '' AND b.barcode = a.barcode))
  WHERE a.created_at = c_marca;

  SELECT count(*) INTO v_stock_ruim
  FROM public.produtos p
  LEFT JOIN public.estoque e ON e.produto_id = p.id AND e.filial_id = '1'
  WHERE p.created_at = c_marca AND (p.stock <> 0 OR e.quantidade IS DISTINCT FROM 0);

  IF v_criados <> v_criar OR v_estoque <> v_criar THEN
    RAISE EXCEPTION 'Contagem divergente: previstos %, produtos %, estoque %', v_criar, v_criados, v_estoque;
  END IF;
  IF v_f1_depois <> v_f1_antes + v_criar THEN
    RAISE EXCEPTION 'Filial 1 deveria ter % produtos e tem %', v_f1_antes + v_criar, v_f1_depois;
  END IF;
  IF v_hash_depois IS DISTINCT FROM v_hash_antes THEN
    RAISE EXCEPTION 'Algum produto antigo da Filial 1 foi alterado';
  END IF;
  IF v_f2_depois <> v_f2_antes OR v_f3_depois <> v_f3_antes THEN
    RAISE EXCEPTION 'Filial 2 ou 3 mudou de tamanho';
  END IF;
  IF v_dup > 0 THEN
    RAISE EXCEPTION 'Código ou código de barras repetido em % produto(s)', v_dup;
  END IF;
  IF v_stock_ruim > 0 THEN
    RAISE EXCEPTION '% produto(s) novo(s) sem saldo zero', v_stock_ruim;
  END IF;

  IF c_ensaio THEN
    RAISE EXCEPTION 'ENSAIO OK (nada foi gravado). Filial 1: % -> %. Criaria % produtos com 0 unidades. Ignorados por já existirem na Filial 1: %',
      v_f1_antes, v_f1_depois, v_criar, COALESCE(v_ignorados, '(nenhum)');
  END IF;

  RAISE NOTICE 'COPIA FEITA. Filial 1: % -> %. Criados: %. Marca para desfazer: created_at = %',
    v_f1_antes, v_f1_depois, v_criar, c_marca;
END
$$;
