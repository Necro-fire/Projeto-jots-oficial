-- Homologação. Não atribui cargos, não concede acesso ao PDV e não movimenta estoque.
insert into public.permissions(module, action, description)
values ('vendedor_externo','acessar','Vendedor externo · abrir vendas, clientes, visitas e metas ao entrar')
on conflict (module,action) do nothing;

create schema if not exists externo_piloto;
revoke all on schema externo_piloto from public, anon, authenticated;
create table externo_piloto.registros (
 seq bigint generated always as identity primary key,
 titular uuid not null,
 filial text not null,
 classe text not null check (classe in ('venda','cliente','visita')),
 chave text not null,
 dados jsonb not null,
 criado timestamptz not null default now(),
 unique(titular,classe,chave)
);
create index registros_externo_cursor on externo_piloto.registros(titular,seq);
alter table externo_piloto.registros enable row level security;
revoke all on externo_piloto.registros from public, anon, authenticated;
create function externo_piloto.sincronizar(lote jsonb, desde bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare pessoa uuid:=auth.uid(); loja text; item jsonb; d jsonb; resp jsonb;
begin
 if pessoa is null or not coalesce(public.has_permission(pessoa,'vendedor_externo','acessar'),false)
    or coalesce(public.has_role(pessoa,'admin'),false) then
   raise exception 'Acesso externo não autorizado' using errcode='42501';
 end if;
 select f.filial_id::text into loja from public.funcionarios_auth f where f.user_id=pessoa and f.status='active';
 if loja is null then raise exception 'Funcionário sem vínculo ativo' using errcode='42501'; end if;
 if desde is null or desde<0 or jsonb_typeof(lote) is distinct from 'array' or jsonb_array_length(lote)>30 or octet_length(lote::text)>180000 then raise exception 'Lote inválido';end if;
 if jsonb_array_length(lote)>0 then perform pg_advisory_xact_lock(260017,hashtext(pessoa::text));end if;
 for item in select value from jsonb_array_elements(lote) loop
   d:=item->'dados';
   if coalesce(item->>'id','') !~ '^[A-Za-z0-9._:-]{1,120}$' or jsonb_typeof(d) is distinct from 'object' then raise exception 'Registro inválido'; end if;
   if item->>'tipo'='venda' then
     if coalesce((d->>'total')::bigint,0) not between 1 and 100000000 or coalesce((d->>'qty')::int,0) not between 1 and 99999 or coalesce((d->>'armacoes')::int,-1) not between 0 and (d->>'qty')::int or coalesce(jsonb_array_length(d->'detalhes'),0)=0 then raise exception 'Venda inválida';end if;
     d:=d-'ficha'-'cpf'-'doc'-'fone';
   elsif item->>'tipo'='cliente' then
     d:=jsonb_build_object('nome',d->>'nome','cidade',d->>'cidade','estado',d->>'estado');
   elsif item->>'tipo'='visita' then
     d:=(d-'foto'-'gps'-'verificada')||'{"status":"pendente"}'::jsonb;
   else raise exception 'Evento não permitido' using errcode='42501';end if;
   insert into externo_piloto.registros(titular,filial,classe,chave,dados)
   values(pessoa,loja,item->>'tipo',item->>'id',d) on conflict (titular,classe,chave) do nothing;
 end loop;
 select coalesce(jsonb_agg(to_jsonb(ev) order by seq),'[]') into resp from (
 select seq,'externo'::text as canal,filial as unidade,classe,chave,dados,criado
 from externo_piloto.registros where titular=pessoa and seq>desde order by seq limit 180) ev;
 return resp;
end $$;
revoke all on function externo_piloto.sincronizar(jsonb,bigint) from public, anon, authenticated;
grant usage on schema externo_piloto to authenticated;
grant execute on function externo_piloto.sincronizar(jsonb,bigint) to authenticated;
create function public.vendedor_externo_piloto(lote jsonb,desde bigint)
returns jsonb language sql security invoker set search_path='' as $$select externo_piloto.sincronizar(lote,desde)$$;
revoke all on function public.vendedor_externo_piloto(jsonb,bigint) from public,anon,authenticated;
grant execute on function public.vendedor_externo_piloto(jsonb,bigint) to authenticated;
