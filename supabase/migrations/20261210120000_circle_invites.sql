begin;

create table public.circle_invites (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles on delete cascade,
  token_hash bytea not null unique,
  role text not null check (role in ('member', 'helper')),
  created_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_by uuid references public.profiles on delete set null,
  used_at timestamptz
);
create index circle_invites_by_circle on public.circle_invites (circle_id);

alter table public.circle_invites enable row level security;
revoke all on public.circle_invites from public, anon, authenticated;

create function public.create_circle_invite(circle uuid, invite_role text)
returns table (token text, expires_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare
  invitation_token text;
  expiration timestamptz;
begin
  if private.circle_role(circle) is distinct from 'owner' then
    raise exception 'Invite access denied' using errcode = '42501';
  end if;
  if invite_role is null or invite_role not in ('member', 'helper') then
    raise exception 'Invalid invite role' using errcode = '22023';
  end if;

  invitation_token := gen_random_uuid()::text;
  expiration := clock_timestamp() + interval '48 hours';
  insert into public.circle_invites (circle_id, token_hash, role, created_by, expires_at)
  values (circle, sha256(convert_to(invitation_token, 'UTF8')), invite_role, auth.uid(), expiration);

  return query select invitation_token, expiration;
end;
$$;

create function public.accept_circle_invite(invite_token text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  invitee uuid := auth.uid();
  invitation public.circle_invites%rowtype;
begin
  if invitee is null then
    raise exception 'Sign in required' using errcode = '42501';
  end if;
  if invite_token is null or invite_token !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    raise exception 'Invite unavailable' using errcode = '22023';
  end if;

  select * into invitation from public.circle_invites
  where token_hash = sha256(convert_to(invite_token, 'UTF8'))
  for update;
  if not found then
    raise exception 'Invite unavailable' using errcode = '22023';
  end if;
  if invitation.used_at is not null then
    if invitation.used_by = invitee and private.circle_role(invitation.circle_id) is not null then
      return invitation.circle_id;
    end if;
    raise exception 'Invite unavailable' using errcode = '22023';
  end if;
  if invitation.expires_at <= clock_timestamp() then
    raise exception 'Invite unavailable' using errcode = '22023';
  end if;

  insert into public.circle_members (circle_id, user_id, role)
  values (invitation.circle_id, invitee, invitation.role)
  on conflict (circle_id, user_id) do nothing;
  if found then
    update public.circle_invites set used_at = clock_timestamp(), used_by = invitee
    where id = invitation.id;
  end if;

  return invitation.circle_id;
end;
$$;

revoke execute on function public.create_circle_invite(uuid, text), public.accept_circle_invite(text) from public, anon;
grant execute on function public.create_circle_invite(uuid, text), public.accept_circle_invite(text) to authenticated;

commit;
