-- Correr uma vez no SQL Editor do Supabase
create table if not exists public.plant_events (
    id         bigint generated always as identity primary key,
    plant_id   bigint not null references public.plants(id) on delete cascade,
    user_id    uuid   not null default auth.uid() references auth.users(id) on delete cascade,
    tipo       text   not null check (tipo in ('germinacao','rega','adubacao','transplante','floracao','maduro','praga','nota')),
    data       date   not null default current_date,
    quantidade integer check (quantidade >= 0),
    notas      text,
    foto_path  text,
    created_at timestamptz not null default now()
);
create index if not exists plant_events_plant_idx on public.plant_events (plant_id, data);
alter table public.plant_events enable row level security;
drop policy if exists plant_events_own on public.plant_events;
create policy plant_events_own on public.plant_events for all to authenticated
    using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table public.plants
    add column if not exists seed_origin    text,
    add column if not exists seed_year      integer,
    add column if not exists seed_parent_id bigint references public.plants(id) on delete set null,
    add column if not exists cross_risk     boolean not null default false;

alter table public.nfc_tags
    add column if not exists plant_id bigint references public.plants(id) on delete set null;

insert into storage.buckets (id, name, public) values ('plant-photos', 'plant-photos', false)
on conflict (id) do nothing;
drop policy if exists plant_photos_own on storage.objects;
create policy plant_photos_own on storage.objects for all to authenticated
    using      (bucket_id = 'plant-photos' and (storage.foldername(name))[1] = auth.uid()::text)
    with check (bucket_id = 'plant-photos' and (storage.foldername(name))[1] = auth.uid()::text);
