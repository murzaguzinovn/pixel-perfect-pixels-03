create table public.requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  customer_name text not null check (char_length(customer_name) between 2 and 80),
  customer_phone text not null check (customer_phone ~ '^\+77[0-9]{9}$'),
  city text not null default 'Алматы' check (char_length(city) between 2 and 80),
  category text not null check (char_length(category) <= 50),
  description text not null check (char_length(description) between 10 and 2000),
  budget text check (budget is null or char_length(budget) <= 50),
  desired_deadline text check (desired_deadline is null or char_length(desired_deadline) <= 100),
  district text check (district is null or char_length(district) <= 200),
  image_url text check (image_url is null or char_length(image_url) <= 500),
  photo_paths text[] not null default '{}' check (coalesce(array_length(photo_paths,1),0) <= 5),
  wishes text check (wishes is null or char_length(wishes) <= 1000),
  status text not null default 'new' check (status in ('new','in_progress','completed','cancelled')),
  admin_note text check (admin_note is null or char_length(admin_note) <= 2000)
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role text not null check (role in ('admin')),
  unique (user_id, role)
);

grant insert on public.requests to anon, authenticated;
grant select, update, delete on public.requests to authenticated;
grant all on public.requests to service_role;
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;

alter table public.requests enable row level security;
alter table public.user_roles enable row level security;

create or replace function public.is_admin(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = 'admin')
$$;

create policy "Users see own roles" on public.user_roles for select to authenticated using (user_id = auth.uid());

create policy "Anyone can submit a new request" on public.requests for insert to anon, authenticated
  with check (status = 'new' and admin_note is null);
create policy "Admins read requests" on public.requests for select to authenticated using (public.is_admin(auth.uid()));
create policy "Admins update requests" on public.requests for update to authenticated using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));
create policy "Admins delete requests" on public.requests for delete to authenticated using (public.is_admin(auth.uid()));

create policy "Anyone can upload request photos" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'request-photos');
create policy "Admins read request photos" on storage.objects for select to authenticated
  using (bucket_id = 'request-photos' and public.is_admin(auth.uid()));
create policy "Admins delete request photos" on storage.objects for delete to authenticated
  using (bucket_id = 'request-photos' and public.is_admin(auth.uid()));