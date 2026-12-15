-- Supabase SQL Editor で実行。既存の行と旧選択肢を保持し、保存用コードを追加する。
begin;
do $parking$
declare
  field record;
  rule record;
  codes text[];
  code text;
begin
  for field in
    select a.attname, a.attnum, t.typtype, t.oid::regtype as column_type
    from pg_attribute a join pg_type t on t.oid = a.atttypid
    where a.attrelid = 'public.toilets'::regclass
      and a.attname in ('car_parking', 'truck_parking')
  loop
    codes := case when field.attname = 'car_parking'
      then array['parking', 'shoulder', 'difficult']
      else array['large_lot', 'four_ton_lot', 'wide_shoulder', 'difficult'] end;

    if field.typtype = 'e' then
      foreach code in array codes loop
        execute format('alter type %s add value if not exists %L', field.column_type, code);
      end loop;
    end if;

    -- 対象列単独の IN リストに保存コードを追加する。既存の許可値も維持する。
    for rule in
      select c.conname, pg_get_expr(c.conbin, c.conrelid) as predicate
      from pg_constraint c
      where c.conrelid = 'public.toilets'::regclass and c.contype = 'c'
        and c.conkey = array[field.attnum]
        and pg_get_expr(c.conbin, c.conrelid) like '%= ANY (%'
    loop
      if not exists (
        select 1 from unnest(codes) as items(value)
        where strpos(rule.predicate, quote_literal(items.value)) = 0
      ) then
        continue;
      end if;
      execute format('alter table public.toilets drop constraint %I', rule.conname);
      execute format(
        'alter table public.toilets add constraint %I check ((%s) or %I::text in (%s))',
        rule.conname, rule.predicate, field.attname,
        (select string_agg(quote_literal(value), ', ') from unnest(codes) as items(value))
      );
    end loop;
  end loop;
end
$parking$;
commit;
