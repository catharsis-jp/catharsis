-- Supabase SQL Editor でアプリ更新前に実行。既存の false と旧評価は保持する。
begin;

alter table public.toilets
  add column if not exists chain_name text,
  add column if not exists updated_by text default 'カタルシス',
  add column if not exists is_surveyed boolean default true,
  add column if not exists is_anchor boolean default false;

alter table public.toilets
  alter column updated_by set default 'カタルシス',
  alter column is_surveyed set default true,
  alter column is_anchor set default false,
  alter column cleanliness drop not null;

-- 旧スキーマの単一列の選択肢制約のみ更新。複数列にまたがる制約は保持。
do $migration$
declare
  item record;
  field record;
  option_value text;
begin
  for item in
    select c.conname from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and c.conkey = array[a.attnum]
    where c.conrelid = 'public.toilets'::regclass and c.contype = 'c'
      and a.attname in ('toilet_status', 'cleanliness')
      and pg_get_constraintdef(c.oid) like '%= ANY (%'
  loop
    execute format('alter table public.toilets drop constraint %I', item.conname);
  end loop;

  for field in
    select a.attname, t.oid::regtype as enum_type
    from pg_attribute a join pg_type t on t.oid = a.atttypid
    where a.attrelid = 'public.toilets'::regclass and t.typtype = 'e'
      and a.attname in ('toilet_status', 'cleanliness')
  loop
    foreach option_value in array (case when field.attname = 'toilet_status'
      then array['no_ask', 'time_limited'] else array['basic'] end)
    loop
      execute format('alter type %s add value if not exists %L', field.enum_type, option_value);
    end loop;
  end loop;
end
$migration$;

-- ::text により text / varchar / enum で共通のチェックを使用。
alter table public.toilets
  drop constraint if exists catharsis_status_values,
  drop constraint if exists catharsis_cleanliness_values;
alter table public.toilets
  add constraint catharsis_status_values check
    (toilet_status::text in ('ok', 'no_ask', 'time_limited', 'ng', 'conditional')),
  add constraint catharsis_cleanliness_values check
    (cleanliness::text in ('clean', 'normal', 'basic', 'dirty'));

commit;
