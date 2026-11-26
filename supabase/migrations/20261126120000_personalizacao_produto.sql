-- Personalização de produto (ex.: estojo personalizado).
--
-- Defeito: o campo "Personalizado?" do cadastro existia só na tela. Não havia coluna no banco,
-- então a opção voltava desligada e o PDV não cobrava o acréscimo.
--
--  * produtos: guarda se aceita personalização e o acréscimo por unidade.
--  * venda_items: guarda o acréscimo cobrado em cada item (aparece no cupom).
--  * salvar_produto: aceita os dois campos novos.
--  * criar_venda: aceita items[].personalizado e valida o preço com o acréscimo CADASTRADO.
--  * criar_venda: aceita descontos de atacado SOMADOS no mesmo item (antes só uma regra por vez,
--    e a venda com dois descontos era recusada com "Preço não confere").
--    O restante das duas funções é igual ao da migração 20261011100000.
--
-- Aplicar ANTES de publicar a tela nova. Idempotente: pode ser reaplicada.

ALTER TABLE public.produtos ADD COLUMN IF NOT EXISTS personalizado boolean NOT NULL DEFAULT false;
ALTER TABLE public.produtos ADD COLUMN IF NOT EXISTS acrescimo_personalizado numeric(10,2) NOT NULL DEFAULT 0
  CHECK (acrescimo_personalizado >= 0);
ALTER TABLE public.venda_items ADD COLUMN IF NOT EXISTS acrescimo_personalizacao numeric(10,2) NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.salvar_produto(
  _dados jsonb, _produto_id uuid DEFAULT NULL, _filiais text[] DEFAULT NULL, _quantidade integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c_permitidas CONSTANT text[] := ARRAY[
    'referencia','model','classificacao','category','retail_price','custo','description','image_url',
    'is_acessorio','categoria_idade','genero','estilo','cor_armacao','cor_haste','color','material_aro',
    'material_haste','lens_size','altura_lente','bridge_size','temple_size','tipo_lente','polarizado',
    'tipo_haste','ponte_armacao','subcategoria_acessorio','hash_produto','ncm','categoria_acessorio',
    'tipo_acessorio','variacao_acessorio','cor_acessorio','material_acessorio','tipo_venda',
    'personalizado','acrescimo_personalizado'];
  v_dados jsonb := '{}'::jsonb;
  v_key text;
  v_cols text;
  v_codes jsonb;
  v_row jsonb;
  v_id uuid;
  v_filial text;
  v_atual integer;
  v_result jsonb := '[]'::jsonb;
  v_qtd integer := GREATEST(COALESCE(_quantidade, 0), 0);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Não autenticado' USING ERRCODE = '28000';
  END IF;

  -- só colunas conhecidas; custo só para quem pode ver custo
  FOR v_key IN SELECT jsonb_object_keys(_dados) LOOP
    CONTINUE WHEN NOT (v_key = ANY (c_permitidas));
    CONTINUE WHEN v_key = 'custo' AND NOT public.pode('produtos', 'view_cost');
    v_dados := v_dados || jsonb_build_object(v_key, _dados->v_key);
  END LOOP;

  SELECT string_agg(quote_ident(k), ', ') INTO v_cols FROM jsonb_object_keys(v_dados) k;
  IF v_cols IS NULL THEN
    RAISE EXCEPTION 'Nenhum dado de produto informado';
  END IF;

  IF _produto_id IS NULL THEN
    -- ── criação ──
    IF NOT public.pode('produtos', 'create') THEN
      RAISE EXCEPTION 'Sem permissão para cadastrar produtos' USING ERRCODE = '42501';
    END IF;
    IF _filiais IS NULL OR array_length(_filiais, 1) IS NULL THEN
      RAISE EXCEPTION 'Informe ao menos uma filial';
    END IF;

    FOREACH v_filial IN ARRAY _filiais LOOP
      PERFORM public.assert_filial_access(v_filial);
      v_codes := public.generate_product_codes();
      v_row := v_dados || jsonb_build_object('filial_id', v_filial, 'code', v_codes->>'code', 'barcode', v_codes->>'barcode');

      EXECUTE format(
        'INSERT INTO public.produtos (%1$s, filial_id, code, barcode) '
        'SELECT %1$s, filial_id, code, barcode FROM jsonb_populate_record(NULL::public.produtos, $1) RETURNING id',
        v_cols)
      INTO v_id USING v_row;

      PERFORM set_config('app.estoque_origem', 'cadastro_produto', true);
      PERFORM set_config('app.estoque_ref', v_id::text, true);
      INSERT INTO public.estoque (produto_id, filial_id, quantidade) VALUES (v_id, v_filial, v_qtd)
      ON CONFLICT (produto_id, filial_id) DO UPDATE SET quantidade = EXCLUDED.quantidade;

      v_result := v_result || jsonb_build_object(
        'id', v_id, 'filial_id', v_filial, 'code', v_codes->>'code', 'barcode', v_codes->>'barcode');
    END LOOP;

    INSERT INTO public.audit_logs (user_id, user_name, action, module, details)
    VALUES (auth.uid(), public.current_user_name(), 'create_product', 'produtos',
            jsonb_build_object('produtos', v_result, 'quantidade', v_qtd));
    RETURN v_result;
  END IF;

  -- ── edição ──
  IF NOT public.pode('produtos', 'edit') THEN
    RAISE EXCEPTION 'Sem permissão para editar produtos' USING ERRCODE = '42501';
  END IF;
  SELECT filial_id INTO v_filial FROM public.produtos WHERE id = _produto_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Produto não encontrado';
  END IF;
  PERFORM public.assert_filial_access(v_filial);

  EXECUTE format(
    'UPDATE public.produtos SET (%1$s) = (SELECT %1$s FROM jsonb_populate_record(NULL::public.produtos, $1)) WHERE id = $2',
    v_cols)
  USING v_dados, _produto_id;

  PERFORM public.reconcile_inventory_for_product(_produto_id, v_filial);
  SELECT quantidade INTO v_atual FROM public.estoque
  WHERE produto_id = _produto_id AND filial_id = v_filial FOR UPDATE;
  PERFORM public._estoque_mover(_produto_id, v_filial, v_qtd - v_atual, 'edicao_produto', _produto_id);

  INSERT INTO public.audit_logs (user_id, user_name, action, module, details)
  VALUES (auth.uid(), public.current_user_name(), 'edit_product', 'produtos',
          jsonb_build_object('produto_id', _produto_id, 'estoque_de', v_atual, 'estoque_para', v_qtd));

  RETURN jsonb_build_array(jsonb_build_object('id', _produto_id, 'filial_id', v_filial));
END;
$$;

CREATE OR REPLACE FUNCTION public.criar_venda(_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c_tol CONSTANT numeric := 0.011;
  c_teto_juros CONSTANT numeric := 1.13;

  v_uid uuid := auth.uid();
  v_nome text;
  v_filial text := NULLIF(btrim(_payload->>'filial_id'), '');
  v_origin text := COALESCE(NULLIF(btrim(_payload->>'origin'), ''), 'stock');
  v_method text := btrim(COALESCE(_payload->>'payment_method', ''));
  v_client_id uuid := NULLIF(_payload->>'client_id', '')::uuid;
  v_client_name text := COALESCE(_payload->>'client_name', '');
  v_is_consignado boolean;
  v_items jsonb := COALESCE(_payload->'items', '[]'::jsonb);
  v_splits jsonb := COALESCE(_payload->'splits', '[]'::jsonb);
  v_cids jsonb := COALESCE(_payload->'consignado_ids', '[]'::jsonb);
  v_caixa_id uuid;

  v_it jsonb;
  v_cid text;
  v_csg public.consignados%ROWTYPE;
  v_prod RECORD;
  v_qty integer;
  v_n integer;
  v_price numeric;
  v_ok boolean;
  v_items_total numeric := 0;
  v_discount numeric := 0;
  v_total numeric;
  v_sum_amount numeric := 0;
  v_split jsonb;
  v_amount numeric;
  v_final numeric;
  v_venda public.vendas%ROWTYPE;
  v_label text;
  v_csg_id uuid;
  v_parc integer;
  v_int integer;
  v_m text[];
  v_pers boolean;
  v_acr numeric;
  v_base numeric;
  v_precos float8[];
  v_regra RECORD;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Não autenticado' USING ERRCODE = '28000';
  END IF;
  IF NOT (public.has_role(v_uid, 'admin')
       OR public.has_permission(v_uid, 'pdv', 'sell')
       OR public.has_permission(v_uid, 'vendas', 'manage')
       OR public.has_permission(v_uid, 'vendas', 'create')) THEN
    RAISE EXCEPTION 'Sem permissão para realizar vendas' USING ERRCODE = '42501';
  END IF;
  v_nome := public.current_user_name();

  IF v_filial IS NULL THEN
    RAISE EXCEPTION 'Filial é obrigatória';
  END IF;
  PERFORM public.assert_filial_access(v_filial);

  IF v_origin NOT IN ('stock', 'consignado') THEN
    RAISE EXCEPTION 'Origem de venda inválida';
  END IF;
  v_is_consignado := v_origin = 'consignado';

  IF jsonb_typeof(v_items) <> 'array' OR jsonb_array_length(v_items) = 0 THEN
    RAISE EXCEPTION 'Adicione ao menos um produto à venda';
  END IF;
  IF v_method = '' THEN
    RAISE EXCEPTION 'Selecione a forma de pagamento';
  END IF;

  SELECT id INTO v_caixa_id
  FROM public.caixas
  WHERE filial_id = v_filial AND status = 'aberto'
  ORDER BY aberto_em DESC
  LIMIT 1;
  IF v_caixa_id IS NULL THEN
    RAISE EXCEPTION 'O caixa da filial % está fechado. Abra o caixa para realizar vendas.', v_filial;
  END IF;

  FOR v_it IN SELECT * FROM jsonb_array_elements(v_items) LOOP
    v_qty := (v_it->>'quantity')::integer;
    v_price := ROUND((v_it->>'unit_price')::numeric, 2);
    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Quantidade inválida';
    END IF;
    IF v_price IS NULL OR v_price < 0 THEN
      RAISE EXCEPTION 'Preço inválido';
    END IF;

    SELECT id, filial_id, retail_price, is_acessorio, estilo, subcategoria_acessorio,
           categoria_acessorio, status, model, referencia, personalizado, acrescimo_personalizado
    INTO v_prod
    FROM public.produtos WHERE id = (v_it->>'produto_id')::uuid;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Produto não encontrado';
    END IF;
    IF v_prod.filial_id <> v_filial THEN
      RAISE EXCEPTION 'O produto % não pertence à filial da venda', COALESCE(NULLIF(v_prod.model, ''), v_prod.referencia);
    END IF;

    -- Personalização marcada na venda: o acréscimo cadastrado no produto soma ao preço de tabela
    -- (e os descontos incidem sobre esse total). O valor vem do banco, nunca do navegador.
    v_pers := COALESCE((v_it->>'personalizado')::boolean, false);
    IF v_pers AND NOT (v_prod.personalizado AND v_prod.acrescimo_personalizado > 0) THEN
      RAISE EXCEPTION 'O produto % não aceita personalização. Retire-o da sacola e adicione novamente.',
        COALESCE(NULLIF(v_prod.model, ''), v_prod.referencia);
    END IF;
    v_base := v_prod.retail_price + CASE WHEN v_pers THEN v_prod.acrescimo_personalizado ELSE 0 END;

    v_ok := ABS(v_price - v_base) <= c_tol;
    IF NOT v_ok AND NOT v_is_consignado THEN
      -- O PDV soma os descontos marcados no mesmo item. Aqui são montados todos os preços possíveis
      -- com as regras válidas, na mesma ordem e com o mesmo arredondamento do PDV (descontoAtacado.ts:
      -- percentuais primeiro, do maior para o menor, depois os valores fixos; centavos a cada passo).
      v_precos := ARRAY[v_base::float8];
      FOR v_regra IN
        SELECT r.tipo_valor, r.valor_desconto::float8 AS valor
        FROM public.descontos_atacado r
        WHERE r.status = 'active'
          AND (
            r.tipo_desconto = 'todos'
            OR (r.tipo_desconto = 'todas_armacoes' AND NOT v_prod.is_acessorio)
            OR (r.tipo_desconto = 'todos_acessorios' AND v_prod.is_acessorio)
            OR (r.tipo_desconto = 'armacao_especifica' AND NOT v_prod.is_acessorio AND v_prod.estilo = r.categoria)
            OR (r.tipo_desconto = 'acessorio_especifico' AND v_prod.is_acessorio
                AND (v_prod.subcategoria_acessorio = r.categoria OR v_prod.categoria_acessorio = r.categoria))
            OR (r.tipo_desconto = 'produto' AND r.produto_id = v_prod.id)
          )
          AND (
            SELECT COALESCE(SUM((i->>'quantity')::integer), 0)
            FROM jsonb_array_elements(v_items) i
            JOIN public.produtos pp ON pp.id = (i->>'produto_id')::uuid
            WHERE (
              r.tipo_desconto = 'todos'
              OR (r.tipo_desconto = 'todas_armacoes' AND NOT pp.is_acessorio)
              OR (r.tipo_desconto = 'todos_acessorios' AND pp.is_acessorio)
              OR (r.tipo_desconto = 'armacao_especifica' AND NOT pp.is_acessorio AND pp.estilo = r.categoria)
              OR (r.tipo_desconto = 'acessorio_especifico' AND pp.is_acessorio
                  AND (pp.subcategoria_acessorio = r.categoria OR pp.categoria_acessorio = r.categoria))
              OR (r.tipo_desconto = 'produto' AND r.produto_id = pp.id)
            )
          ) >= r.quantidade_minima
        ORDER BY (r.tipo_valor <> 'percentual'), r.valor_desconto DESC
      LOOP
        SELECT array_agg(DISTINCT s.p) INTO v_precos
        FROM (
          SELECT unnest(v_precos) AS p
          UNION ALL
          SELECT GREATEST(0::float8, floor(
                   (CASE WHEN v_regra.tipo_valor = 'percentual'
                         THEN x * (1::float8 - v_regra.valor / 100::float8)
                         ELSE x - v_regra.valor END) * 100::float8 + 0.5::float8) / 100::float8)
          FROM unnest(v_precos) AS x
        ) s;
      END LOOP;
      v_ok := EXISTS (SELECT 1 FROM unnest(v_precos) AS x WHERE ABS(v_price - x::numeric) <= c_tol);
    END IF;
    IF NOT v_ok THEN
      RAISE EXCEPTION 'Preço informado para % não confere com a tabela de preços', COALESCE(NULLIF(v_prod.model, ''), v_prod.referencia);
    END IF;

    v_items_total := v_items_total + ROUND(v_price * v_qty, 2);
    IF v_base > v_price THEN
      v_discount := v_discount + ROUND((v_base - v_price) * v_qty, 2);
    END IF;
  END LOOP;

  IF jsonb_typeof(v_splits) = 'array' AND jsonb_array_length(v_splits) > 0 THEN
    v_total := 0;
    FOR v_split IN SELECT * FROM jsonb_array_elements(v_splits) LOOP
      v_amount := ROUND((v_split->>'amount')::numeric, 2);
      v_final := ROUND(COALESCE((v_split->>'final_amount')::numeric, v_amount), 2);
      IF COALESCE(btrim(v_split->>'method'), '') = '' THEN
        RAISE EXCEPTION 'Forma de pagamento inválida';
      END IF;
      IF v_amount IS NULL OR v_amount <= 0 THEN
        RAISE EXCEPTION 'Valor de pagamento inválido';
      END IF;
      IF v_final < v_amount - c_tol OR v_final > v_amount * c_teto_juros + c_tol THEN
        RAISE EXCEPTION 'Valor com juros fora do limite permitido';
      END IF;
      v_sum_amount := v_sum_amount + v_amount;
      v_total := v_total + v_final;
    END LOOP;
    IF ABS(v_sum_amount - v_items_total) > c_tol THEN
      RAISE EXCEPTION 'A soma dos pagamentos (R$ %) não confere com o total da venda (R$ %)',
        to_char(v_sum_amount, 'FM999999990.00'), to_char(v_items_total, 'FM999999990.00');
    END IF;
  ELSE
    v_total := ROUND(COALESCE((_payload->>'total')::numeric, v_items_total), 2);
    IF lower(v_method) LIKE '%cart%' OR lower(v_method) LIKE '%boleto%' THEN
      IF v_total < v_items_total - c_tol OR v_total > v_items_total * c_teto_juros + c_tol THEN
        RAISE EXCEPTION 'Total com juros fora do limite permitido';
      END IF;
    ELSIF ABS(v_total - v_items_total) > c_tol THEN
      RAISE EXCEPTION 'O total informado (R$ %) não confere com os itens (R$ %)',
        to_char(v_total, 'FM999999990.00'), to_char(v_items_total, 'FM999999990.00');
    END IF;
  END IF;

  INSERT INTO public.vendas
    (client_id, client_name, seller_name, total, discount, payment_method, origin, filial_id, status_boleto)
  VALUES
    (v_client_id, v_client_name, '', v_total, v_discount, v_method, v_origin, v_filial,
     CASE WHEN lower(v_method) LIKE '%boleto%' THEN 'pendente' ELSE '' END)
  RETURNING * INTO v_venda;

  v_label := 'Venda ' || COALESCE(NULLIF(v_venda.sale_code, ''), '#' || v_venda.number);

  -- Conversão de consignado em venda: o estoque já saiu quando o consignado foi criado.
  -- Devolve a quantidade antes dos itens (o trigger de venda baixa de novo) => baixa líquida única.
  IF jsonb_typeof(v_cids) = 'array' AND jsonb_array_length(v_cids) > 0 THEN
    FOR v_cid IN SELECT jsonb_array_elements_text(v_cids) LOOP
      SELECT * INTO v_csg FROM public.consignados WHERE id = v_cid::uuid FOR UPDATE;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Consignado não encontrado';
      END IF;
      IF v_csg.status <> 'consignado' THEN
        RAISE EXCEPTION 'O consignado % não está mais em aberto', v_csg.codigo;
      END IF;
      IF v_csg.filial_id <> v_filial THEN
        RAISE EXCEPTION 'O consignado % pertence a outra filial', v_csg.codigo;
      END IF;

      SELECT COALESCE(SUM((i->>'quantity')::integer), 0) INTO v_n
      FROM jsonb_array_elements(v_items) i WHERE (i->>'produto_id')::uuid = v_csg.produto_id;
      IF v_n < v_csg.quantidade THEN
        RAISE EXCEPTION 'A quantidade vendida é menor que a do consignado %', v_csg.codigo;
      END IF;

      PERFORM public._estoque_mover(v_csg.produto_id, v_filial, v_csg.quantidade, 'conversao_consignado', v_csg.id);

      UPDATE public.consignados SET status = 'vendido', venda_id = v_venda.id WHERE id = v_csg.id;
      PERFORM public._consignado_hist(v_csg.id, 'venda_pdv',
        jsonb_build_object('venda_id', v_venda.id, 'sale_code', v_venda.sale_code,
                           'conversao_carrinho', jsonb_array_length(v_cids) > 1));
    END LOOP;
  END IF;

  FOR v_it IN SELECT * FROM jsonb_array_elements(v_items) LOOP
    v_qty := (v_it->>'quantity')::integer;
    v_price := ROUND((v_it->>'unit_price')::numeric, 2);
    SELECT referencia, model, retail_price, acrescimo_personalizado, COALESCE(custo, 0) AS custo INTO v_prod
    FROM public.produtos WHERE id = (v_it->>'produto_id')::uuid;

    v_acr := CASE WHEN COALESCE((v_it->>'personalizado')::boolean, false)
                  THEN v_prod.acrescimo_personalizado ELSE 0 END;

    INSERT INTO public.venda_items
      (venda_id, produto_id, product_code, product_model, quantity, unit_price, total,
       custo_unitario, status, preco_tabela, acrescimo_personalizacao)
    VALUES
      (v_venda.id, (v_it->>'produto_id')::uuid, v_prod.referencia,
       COALESCE(NULLIF(v_prod.model, ''), v_prod.referencia),
       v_qty, v_price, ROUND(v_price * v_qty, 2), v_prod.custo,
       CASE WHEN v_is_consignado THEN 'consignado' ELSE 'active' END,
       v_prod.retail_price + v_acr, v_acr);

    IF v_is_consignado THEN
      INSERT INTO public.consignados
        (produto_id, cliente_id, filial_id, quantidade, valor_unitario, valor_total, vendedor_nome, venda_id)
      VALUES
        ((v_it->>'produto_id')::uuid, v_client_id, v_filial, v_qty, v_price, ROUND(v_price * v_qty, 2), v_nome, v_venda.id)
      RETURNING id INTO v_csg_id;

      INSERT INTO public.consignado_historico (consignado_id, acao, detalhes, usuario_id, usuario_nome)
      VALUES (v_csg_id, 'criado',
              jsonb_build_object('origem', 'pdv', 'venda_id', v_venda.id, 'quantidade', v_qty, 'valor_unitario', v_price),
              v_uid, v_nome);
    END IF;
  END LOOP;

  IF jsonb_typeof(v_splits) = 'array' AND jsonb_array_length(v_splits) > 0 THEN
    FOR v_split IN SELECT * FROM jsonb_array_elements(v_splits) LOOP
      v_amount := ROUND((v_split->>'amount')::numeric, 2);
      v_final := ROUND(COALESCE((v_split->>'final_amount')::numeric, v_amount), 2);
      INSERT INTO public.caixa_movimentacoes
        (caixa_id, tipo, valor, forma_pagamento, descricao, venda_id, usuario_id, usuario_nome)
      VALUES
        (v_caixa_id, 'venda', v_final, btrim(v_split->>'method'),
         v_label || ' — ' || COALESCE(NULLIF(v_client_name, ''), 'Cliente avulso') || ' (' || btrim(v_split->>'method') || ')',
         v_venda.id, v_uid, v_nome);

      IF lower(v_split->>'method') LIKE '%boleto%' THEN
        v_m := regexp_match(v_split->>'method', '(\d+)x/(\d+)d');
        v_parc := COALESCE(v_m[1]::integer, 1);
        v_int := COALESCE(v_m[2]::integer, 30);
        PERFORM public._criar_boleto_alertas(v_venda.id, v_filial, v_amount, v_parc, v_int);
      END IF;
    END LOOP;
  ELSE
    INSERT INTO public.caixa_movimentacoes
      (caixa_id, tipo, valor, forma_pagamento, descricao, venda_id, usuario_id, usuario_nome)
    VALUES
      (v_caixa_id, 'venda', v_total, v_method,
       v_label || ' — ' || COALESCE(NULLIF(v_client_name, ''), 'Cliente avulso'),
       v_venda.id, v_uid, v_nome);

    IF lower(v_method) LIKE '%boleto%' THEN
      v_m := regexp_match(v_method, '(\d+)x/(\d+)d');
      v_parc := COALESCE(v_m[1]::integer, 1);
      v_int := COALESCE(v_m[2]::integer, 30);
      PERFORM public._criar_boleto_alertas(v_venda.id, v_filial, v_total, v_parc, v_int);
    END IF;
  END IF;

  INSERT INTO public.audit_logs (user_id, user_name, action, module, details)
  VALUES (v_uid, v_nome, 'create_sale', 'vendas',
          jsonb_build_object('venda_id', v_venda.id, 'total', v_total, 'filial_id', v_filial, 'origin', v_origin));

  RETURN to_jsonb(v_venda);
END;
$$;

-- Faz a API enxergar as colunas novas sem esperar.
NOTIFY pgrst, 'reload schema';
