-- Somente leitura de vendas externas para contas administrativas.
-- Instalar depois da migração vendedor_externo_piloto.
create or replace function externo_piloto.instante(dados jsonb, criado timestamptz)
returns timestamptz language plpgsql stable security invoker set search_path='' as $$
begin
 if (dados->>'at') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T' then
   return (dados->>'at')::timestamptz;
 end if;
 return criado;
exception when invalid_datetime_format or datetime_field_overflow then return criado;
end $$;
revoke all on function externo_piloto.instante(jsonb,timestamptz) from public,anon,authenticated;

create or replace function externo_piloto.desempenho(mes date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare inicio timestamptz; fim timestamptz; res jsonb;
begin
 if auth.uid() is null or not coalesce(public.has_role(auth.uid(),'admin'),false)
 then raise exception 'Apenas administradores' using errcode='42501'; end if;
 if mes is null or extract(day from mes)<>1 then raise exception 'Informe o primeiro dia do mês'; end if;
 inicio:=mes::timestamp at time zone 'America/Fortaleza';
 fim:=(mes+interval '1 month') at time zone 'America/Fortaleza';
 with periodo as materialized (
   select r.titular,r.seq,r.chave,r.classe,r.filial,r.dados,x.instante
   from externo_piloto.registros r cross join lateral
     (select externo_piloto.instante(r.dados,r.criado) as instante) x
   where x.instante>=inicio and x.instante<fim
 ), equipe as (
   select f.user_id as id from public.funcionarios_auth f where f.status='active'
     and f.user_id is not null and public.has_permission(f.user_id,'vendedor_externo','acessar')
     and not public.has_role(f.user_id,'admin')
   union select titular from periodo
 ), nomes as (
   select e.id,coalesce(max(nullif(f.nome,'')),'Externo '||left(e.id::text,6)) nome
   from equipe e left join public.funcionarios_auth f on f.user_id=e.id group by e.id
 )
 select jsonb_build_object(
   'equipe',coalesce((select jsonb_agg(to_jsonb(n) order by n.nome,n.id) from nomes n),'[]'::jsonb),
   'eventos',coalesce((select jsonb_agg(jsonb_build_object('titular',titular,'chave',chave,'classe',classe,
   'criado',instante,'filial',filial,'dados',case classe
     when 'venda' then jsonb_build_object('client',dados->'client','payment',dados->'payment','terms',dados->'terms',
       'qty',dados->'qty','armacoes',dados->'armacoes','total',dados->'total','detalhes',dados->'detalhes')
     when 'visita' then jsonb_build_object('nome',dados->'nome','resultado',dados->'resultado','status',dados->'status')
     else jsonb_build_object('nome',dados->'nome','cidade',dados->'cidade') end)
     order by instante desc,seq desc) from periodo),'[]'::jsonb)
 ) into res;
 return res;
end $$;
revoke all on function externo_piloto.desempenho(date) from public,anon,authenticated;
grant execute on function externo_piloto.desempenho(date) to authenticated;
create or replace function public.desempenho_vendedores_externos(mes date)
returns jsonb language sql stable security invoker set search_path='' as $$select externo_piloto.desempenho(mes)$$;
revoke all on function public.desempenho_vendedores_externos(date) from public,anon,authenticated;
grant execute on function public.desempenho_vendedores_externos(date) to authenticated;
