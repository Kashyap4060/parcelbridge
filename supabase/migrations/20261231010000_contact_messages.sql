-- Messages from the public contact form. Only the server can read or write them.
create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  subject text not null,
  message text not null,
  sender_hash text not null, -- keyed hash of the network address, only for limiting spam
  created_at timestamptz not null default now(),
  handled_at timestamptz
);
create index contact_messages_recent on public.contact_messages (created_at desc);
alter table public.contact_messages enable row level security;

create function public.save_contact_message(p_name text, p_email text, p_subject text, p_message text, p_sender text)
returns jsonb language plpgsql set search_path = '' as $$
declare mine int; everyone int;
begin
  perform pg_advisory_xact_lock(hashtext('contact_messages'));
  select count(*) filter (where sender_hash = p_sender), count(*) into mine, everyone
    from public.contact_messages where created_at > now() - interval '1 hour';
  -- Many people can share one mobile network address, so the personal limit is not tight.
  if mine >= 10 or everyone >= 200 then return jsonb_build_object('ok', false, 'error', 'too_many_messages'); end if;
  insert into public.contact_messages (name, email, subject, message, sender_hash) values (p_name, p_email, p_subject, p_message, p_sender);
  return jsonb_build_object('ok', true);
end $$;

revoke all on public.contact_messages from anon, authenticated;
grant all on public.contact_messages to service_role;
revoke execute on function public.save_contact_message(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.save_contact_message(text, text, text, text, text) to service_role;
