begin;

create schema if not exists private;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null,
  created_at timestamptz not null default now()
);

create table public.care_circles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  elder_name text not null check (char_length(btrim(elder_name)) between 1 and 80),
  elder_language text not null check (elder_language in ('en', 'zh', 'ms', 'ta')),
  elder_birth_date date check (elder_birth_date >= date '1900-01-01'),
  elder_notes text not null default '' check (char_length(elder_notes) <= 400),
  created_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now()
);

create table public.circle_members (
  circle_id uuid references public.care_circles on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  role text not null check (role in ('owner', 'member', 'helper')),
  joined_at timestamptz not null default now(),
  primary key (circle_id, user_id)
);
create index circle_members_by_user on public.circle_members (user_id, circle_id);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles on delete cascade,
  uploaded_by uuid references public.profiles on delete set null,
  storage_path text unique,
  doc_type text not null default 'other' check (doc_type in ('medication_label', 'discharge_letter', 'appointment_slip', 'other')),
  status text not null default 'processing' check (status in ('processing', 'ready', 'confirmed', 'failed')),
  processing_started_at timestamptz,
  extracted_json jsonb,
  summary_en text,
  summary_translated text,
  summary_language text check (summary_language in ('en', 'zh', 'ms', 'ta')),
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (circle_id, id),
  check (storage_path is null or storage_path ~ (
    '^' || circle_id::text || '/' || id::text || '\.(jpg|png|heic|heif)$'
  ))
);

create table public.medications (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles on delete cascade,
  document_id uuid,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  dose text not null check (char_length(btrim(dose)) between 1 and 120),
  instructions text not null default '' check (char_length(instructions) <= 240),
  start_date date not null,
  end_date date check (end_date >= start_date),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (circle_id, id),
  foreign key (circle_id, document_id) references public.documents (circle_id, id)
);
create index medications_by_document on public.medications (circle_id, document_id);

create table public.medication_times (
  id uuid primary key default gen_random_uuid(),
  medication_id uuid not null references public.medications on delete cascade,
  time_of_day time not null check (time_of_day < time '24:00'),
  created_at timestamptz not null default now(),
  unique (medication_id, id),
  unique (medication_id, time_of_day)
);

create table public.dose_logs (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null,
  medication_id uuid not null,
  medication_time_id uuid not null,
  scheduled_for timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'given', 'missed')),
  completed_by uuid references public.profiles on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (medication_time_id, scheduled_for),
  foreign key (circle_id, medication_id) references public.medications (circle_id, id) on delete cascade,
  foreign key (medication_id, medication_time_id) references public.medication_times (medication_id, id) on delete cascade
);
create index dose_logs_by_circle_time on public.dose_logs (circle_id, scheduled_for);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles on delete cascade,
  document_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 100),
  starts_at timestamptz not null,
  location text not null default '' check (char_length(location) <= 160),
  notes text not null default '' check (char_length(notes) <= 300),
  escort_user_id uuid references public.profiles on delete set null,
  created_at timestamptz not null default now(),
  foreign key (circle_id, document_id) references public.documents (circle_id, id)
);
create index appointments_by_circle_time on public.appointments (circle_id, starts_at);

create function private.singapore_today() returns date
language sql stable set search_path = ''
as $$ select (now() at time zone 'Asia/Singapore')::date $$;

create function private.circle_role(target uuid) returns text
language sql stable security definer set search_path = ''
as $$
  select role from public.circle_members where circle_id = target and user_id = (select auth.uid())
$$;

create function private.can_read_profile(target uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select target = (select auth.uid()) or exists (
    select 1 from public.circle_members mine
    join public.circle_members theirs using (circle_id)
    where mine.user_id = (select auth.uid()) and theirs.user_id = target
  )
$$;

create function private.create_profile() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(nullif(btrim(new.raw_user_meta_data->>'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data->>'name'), ''), 'Caregiver'), 100));
  return new;
end;
$$;

create trigger create_care_circle_profile
after insert on auth.users
for each row execute function private.create_profile();

insert into public.profiles (id, display_name)
select id, left(coalesce(nullif(btrim(raw_user_meta_data->>'full_name'), ''),
  nullif(btrim(raw_user_meta_data->>'name'), ''), 'Caregiver'), 100)
from auth.users on conflict (id) do nothing;

alter table public.profiles enable row level security;
alter table public.care_circles enable row level security;
alter table public.circle_members enable row level security;
alter table public.documents enable row level security;
alter table public.medications enable row level security;
alter table public.medication_times enable row level security;
alter table public.dose_logs enable row level security;
alter table public.appointments enable row level security;

revoke all on public.profiles, public.care_circles, public.circle_members, public.documents,
  public.medications, public.medication_times, public.dose_logs, public.appointments from anon, authenticated;
grant select on public.profiles, public.care_circles, public.circle_members, public.documents,
  public.medications, public.medication_times, public.dose_logs, public.appointments to authenticated, service_role;
grant update (name, elder_name, elder_birth_date, elder_language, elder_notes) on public.care_circles to authenticated;
grant update on public.documents to service_role;

create policy profiles_read on public.profiles for select to authenticated
using (private.can_read_profile(id));
create policy circles_read on public.care_circles for select to authenticated
using (private.circle_role(id) in ('owner', 'member'));
create policy circles_edit on public.care_circles for update to authenticated
using (private.circle_role(id) = 'owner')
with check (private.circle_role(id) = 'owner' and
  (elder_birth_date is null or elder_birth_date <= private.singapore_today()));
create policy members_read on public.circle_members for select to authenticated
using (private.circle_role(circle_id) is not null);
create policy documents_read on public.documents for select to authenticated
using (private.circle_role(circle_id) in ('owner', 'member'));
create policy medications_read on public.medications for select to authenticated
using (
  private.circle_role(circle_id) in ('owner', 'member')
  or (private.circle_role(circle_id) = 'helper' and exists (
    select 1 from public.dose_logs d where d.medication_id = medications.id
  ))
);
create policy times_read on public.medication_times for select to authenticated
using (
  exists (select 1 from public.medications m where m.id = medication_times.medication_id
    and private.circle_role(m.circle_id) in ('owner', 'member'))
  or exists (select 1 from public.dose_logs d where d.medication_time_id = medication_times.id)
);
create policy doses_read on public.dose_logs for select to authenticated
using (
  private.circle_role(circle_id) in ('owner', 'member')
  or (private.circle_role(circle_id) = 'helper' and
    (scheduled_for at time zone 'Asia/Singapore')::date = private.singapore_today())
);
create policy appointments_read on public.appointments for select to authenticated
using (private.circle_role(circle_id) in ('owner', 'member'));

create function public.list_care_circles()
returns table (id uuid, name text, elder_name text, elder_language text, elder_birth_date date,
  elder_notes text, role text)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.name, c.elder_name, c.elder_language,
    case when m.role <> 'helper' then c.elder_birth_date end,
    case when m.role <> 'helper' then c.elder_notes end, m.role
  from public.care_circles c join public.circle_members m on c.id = m.circle_id
  where m.user_id = (select auth.uid()) order by c.created_at, c.id
$$;

create function public.create_care_circle(
  circle_name text, elder_name text, elder_language text, elder_birth_date date, elder_notes text
) returns uuid language plpgsql security definer set search_path = ''
as $$
declare circle uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  if elder_birth_date > private.singapore_today() then raise exception 'Invalid birth date' using errcode = '22023'; end if;
  insert into public.care_circles (name, elder_name, elder_language, elder_birth_date, elder_notes, created_by)
  values (btrim(circle_name), btrim(elder_name), elder_language, elder_birth_date, coalesce(btrim(elder_notes), ''), auth.uid())
  returning id into circle;
  insert into public.circle_members (circle_id, user_id, role) values (circle, auth.uid(), 'owner');
  return circle;
end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 10000000, array['image/jpeg', 'image/png', 'image/heic', 'image/heif']);

create function private.can_access_document_path(object_name text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select case when object_name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpg|png|heic|heif)$'
    then private.circle_role(pg_catalog.split_part(object_name, '/', 1)::uuid) in ('owner', 'member')
    else false end
$$;

create policy care_documents_read on storage.objects for select to authenticated
using (bucket_id = 'documents' and private.can_access_document_path(name));
create policy care_documents_upload on storage.objects for insert to authenticated
with check (bucket_id = 'documents' and private.can_access_document_path(name));

create function public.register_care_document(circle uuid, document uuid, object_path text)
returns uuid language plpgsql security definer set search_path = ''
as $$
begin
  if private.circle_role(circle) is distinct from 'owner' and private.circle_role(circle) is distinct from 'member' then
    raise exception 'Document access denied' using errcode = '42501';
  end if;
  if object_path is not null and not exists (
    select 1 from storage.objects where bucket_id = 'documents' and name = object_path and owner_id = auth.uid()::text
  ) then
    raise exception 'Photo unavailable' using errcode = '22023';
  end if;
  insert into public.documents (id, circle_id, uploaded_by, storage_path, status)
  values (document, circle, auth.uid(), object_path, case when object_path is null then 'ready' else 'processing' end)
  on conflict (id) do nothing;
  if not exists (
    select 1 from public.documents where id = document and circle_id = circle
      and uploaded_by = auth.uid() and storage_path is not distinct from object_path
  ) then
    raise exception 'Document access denied' using errcode = '42501';
  end if;
  return document;
end;
$$;

create function private.generate_doses(circle uuid) returns void
language sql set search_path = ''
as $$
  insert into public.dose_logs (circle_id, medication_id, medication_time_id, scheduled_for)
  select m.circle_id, m.id, t.id, (private.singapore_today() + t.time_of_day) at time zone 'Asia/Singapore'
  from public.medications m join public.medication_times t on t.medication_id = m.id
  where m.circle_id = circle and m.active and m.start_date <= private.singapore_today()
    and (m.end_date is null or m.end_date >= private.singapore_today())
  on conflict (medication_time_id, scheduled_for) do nothing
$$;

create function public.ensure_today_doses(circle_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if private.circle_role(circle_id) is null then raise exception 'Circle access denied' using errcode = '42501'; end if;
  perform private.generate_doses(circle_id);
end;
$$;

create function public.mark_dose_given(circle uuid, dose_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if private.circle_role(circle) is null then raise exception 'Circle access denied' using errcode = '42501'; end if;
  update public.dose_logs set status = 'given', completed_by = auth.uid(), completed_at = now()
  where circle_id = circle and id = dose_id and status = 'pending'
    and (scheduled_for at time zone 'Asia/Singapore')::date = private.singapore_today();
  if not found and not exists (
    select 1 from public.dose_logs where circle_id = circle and id = dose_id and status = 'given'
      and (scheduled_for at time zone 'Asia/Singapore')::date = private.singapore_today()
  ) then raise exception 'Dose unavailable' using errcode = '22023'; end if;
end;
$$;

create function public.confirm_care_document(
  circle uuid, document uuid, document_type text, medication_items jsonb, appointment_items jsonb
) returns void language plpgsql security definer set search_path = ''
as $$
declare
  current_status text;
  item jsonb;
  medication uuid;
begin
  if coalesce(private.circle_role(circle), '') not in ('owner', 'member') then
    raise exception 'Document access denied' using errcode = '42501';
  end if;
  select status into current_status from public.documents
  where id = document and circle_id = circle for update;
  if not found then raise exception 'Document unavailable' using errcode = '22023'; end if;
  if current_status = 'confirmed' then return; end if;

  if jsonb_typeof(medication_items) is distinct from 'array' or jsonb_typeof(appointment_items) is distinct from 'array' then
    raise exception 'Review details must be arrays' using errcode = '22023';
  end if;
  if jsonb_array_length(medication_items) > 50 or jsonb_array_length(appointment_items) > 50 then
    raise exception 'Too many schedule items' using errcode = '22023';
  end if;

  for item in select value from jsonb_array_elements(medication_items) loop
    if jsonb_typeof(item->'times') is distinct from 'array' then
      raise exception 'Daily times are required' using errcode = '22023';
    end if;
    if jsonb_array_length(item->'times') not between 1 and 24 or exists (
      select 1 from jsonb_array_elements_text(item->'times') t(value)
      where value is null or value !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    ) then raise exception 'Invalid daily times' using errcode = '22023'; end if;

    insert into public.medications (circle_id, document_id, name, dose, instructions, start_date)
    values (circle, document, btrim(item->>'name'), btrim(item->>'dose'),
      coalesce(btrim(item->>'instructions'), ''), private.singapore_today())
    returning id into medication;
    insert into public.medication_times (medication_id, time_of_day)
    select distinct medication, value::time from jsonb_array_elements_text(item->'times');
  end loop;

  for item in select value from jsonb_array_elements(appointment_items) loop
    if coalesce(item->>'date', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or coalesce(item->>'time', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      raise exception 'Invalid appointment date or time' using errcode = '22023';
    end if;
    insert into public.appointments (circle_id, document_id, title, starts_at, location, notes)
    values (circle, document, btrim(item->>'title'),
      ((item->>'date')::date + (item->>'time')::time) at time zone 'Asia/Singapore',
      coalesce(btrim(item->>'location'), ''), coalesce(btrim(item->>'notes'), ''));
  end loop;

  update public.documents set doc_type = document_type, status = 'confirmed', confirmed_at = now()
  where id = document and circle_id = circle;
  perform private.generate_doses(circle);
end;
$$;

create function public.claim_care_appointment(circle uuid, appointment uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if coalesce(private.circle_role(circle), '') not in ('owner', 'member') then
    raise exception 'Appointment access denied' using errcode = '42501';
  end if;
  update public.appointments set escort_user_id = auth.uid()
  where circle_id = circle and id = appointment and escort_user_id is null and starts_at >= now();
end;
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.singapore_today(), private.circle_role(uuid), private.can_read_profile(uuid),
  private.can_access_document_path(text) to authenticated;

revoke execute on function public.list_care_circles(),
  public.create_care_circle(text, text, text, date, text), public.register_care_document(uuid, uuid, text),
  public.ensure_today_doses(uuid), public.mark_dose_given(uuid, uuid),
  public.confirm_care_document(uuid, uuid, text, jsonb, jsonb), public.claim_care_appointment(uuid, uuid)
from public, anon;
grant execute on function public.list_care_circles(),
  public.create_care_circle(text, text, text, date, text), public.register_care_document(uuid, uuid, text),
  public.ensure_today_doses(uuid), public.mark_dose_given(uuid, uuid),
  public.confirm_care_document(uuid, uuid, text, jsonb, jsonb), public.claim_care_appointment(uuid, uuid)
to authenticated;

alter publication supabase_realtime add table public.dose_logs, public.appointments;

commit;
