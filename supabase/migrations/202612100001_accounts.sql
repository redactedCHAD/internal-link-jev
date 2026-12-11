-- Apply with Supabase CLI. No billing state can be written by a browser.
create extension if not exists pgcrypto;
create table public.accounts (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null default '', created_at timestamptz not null default now()
);
create table public.billing_customers (
 account_id uuid primary key references public.accounts(id) on delete cascade,
 stripe_customer_id text not null unique
);
create table public.allowances (
 id uuid primary key default gen_random_uuid(), account_id uuid not null references public.accounts(id) on delete cascade,
 source_key text not null unique, kind text not null check(kind in ('free','audit','solo','agency')),
 subscription_id text, period_start timestamptz not null default now(), period_end timestamptz,
 audit_limit integer not null check(audit_limit>0), page_limit integer not null check(page_limit>0),
 audits_used integer not null default 0 check(audits_used>=0), pages_reserved integer not null default 0 check(pages_reserved>=0),
 revoked boolean not null default false, check(kind in ('free','audit') or (period_end is not null and subscription_id is not null)), check(period_end is null or period_end>period_start)
);
create index allowances_account on public.allowances(account_id);
create table public.audits (
 id uuid primary key default gen_random_uuid(), account_id uuid not null references public.accounts(id) on delete cascade,
 allowance_id uuid references public.allowances(id), site_url text not null,
 page_limit integer not null check(page_limit between 1 and 5000),
 status text not null default 'queued' check(status in ('queued','running','complete','failed')),
 full_access boolean not null default false, page_count integer, decision_count integer, suggestion_count integer,
 error_message text, created_at timestamptz not null default now(), completed_at timestamptz,
 request_key uuid not null, unique(account_id,request_key)
);
create index audits_account_date on public.audits(account_id,created_at desc);
create table public.audit_suggestions (
 id uuid primary key default gen_random_uuid(), audit_id uuid not null references public.audits(id) on delete cascade,
 rank integer not null check(rank>0), source_url text not null, target_url text not null,
 anchor text not null, paragraph text not null, scores jsonb not null default '{}', unique(audit_id,rank)
);
create table public.audit_artifacts (
 id uuid primary key default gen_random_uuid(), audit_id uuid not null references public.audits(id) on delete cascade,
 kind text not null check(kind in ('csv','xlsx','html','json')), object_path text not null unique,
 filename text not null, bytes bigint not null check(bytes>=0), created_at timestamptz not null default now(), unique(audit_id,kind)
);
create table public.payment_grants (
 source_key text primary key, account_id uuid not null references public.accounts(id) on delete cascade,
 kind text not null check(kind in ('audit','solo','agency')), created_at timestamptz not null default now()
);
create table public.stripe_events (event_id text primary key, event_type text not null, processed_at timestamptz not null default now());

create function public.provision_account() returns trigger language plpgsql security definer set search_path=public as $$
begin
 insert into accounts(id) values(new.id);
 insert into allowances(account_id,source_key,kind,audit_limit,page_limit)
 values(new.id,'free:'||new.id,'free',1,100);
 return new;
end $$;
create trigger pathworthy_account after insert on auth.users for each row execute function public.provision_account();

alter table public.accounts enable row level security;
alter table public.billing_customers enable row level security;
alter table public.allowances enable row level security;
alter table public.audits enable row level security;
alter table public.audit_suggestions enable row level security;
alter table public.audit_artifacts enable row level security;
alter table public.stripe_events enable row level security;
alter table public.payment_grants enable row level security;
create policy own_account on public.accounts for select to authenticated using(id=auth.uid());
create policy own_allowances on public.allowances for select to authenticated using(account_id=auth.uid());
create policy own_audits on public.audits for select to authenticated using(account_id=auth.uid());
create policy visible_suggestions on public.audit_suggestions for select to authenticated using(exists(
 select 1 from public.audits a where a.id=audit_id and a.account_id=auth.uid() and (rank<=3 or a.full_access)
));
create policy paid_artifacts on public.audit_artifacts for select to authenticated using(exists(
 select 1 from public.audits a where a.id=audit_id and a.account_id=auth.uid() and a.full_access
));
-- No user INSERT/UPDATE/DELETE policies. No direct Storage access, even to owners.
grant select on public.accounts,public.allowances,public.audits,public.audit_suggestions,public.audit_artifacts to authenticated;
revoke all on public.billing_customers,public.stripe_events,public.payment_grants from anon,authenticated;
grant all on public.accounts,public.billing_customers,public.allowances,public.audits,public.audit_suggestions,public.audit_artifacts,public.stripe_events,public.payment_grants to service_role;

-- A private bucket is served only through the authorized download endpoint.
insert into storage.buckets(id,name,public,file_size_limit)
values('audit-outputs','audit-outputs',false,52428800) on conflict(id) do update set public=false;

-- Serializes concurrent reservations on the same account. Idempotency keys
-- prevent a retried HTTP request from consuming a second audit allowance.
create function public.reserve_audit(p_account uuid,p_url text,p_pages integer,p_request uuid)
returns uuid language plpgsql security definer set search_path=public as $$
declare existing uuid; grant_row allowances; result uuid;
begin
 perform 1 from accounts where id=p_account for update;
 if not found then raise exception 'Account missing'; end if;
 select id into existing from audits where account_id=p_account and request_key=p_request;
 if existing is not null then return existing; end if;
 if p_pages<1 or p_pages>5000 then raise exception 'Invalid page reservation'; end if;
 select * into grant_row from allowances where account_id=p_account and not revoked
 and period_start<=now() and (period_end is null or period_end>now())
 and audits_used<audit_limit and pages_reserved+p_pages<=page_limit
 order by (kind='free') asc,period_end nulls last,period_start limit 1 for update;
 if not found then raise exception 'No allowance available'; end if;
 update allowances set audits_used=audits_used+1,pages_reserved=pages_reserved+p_pages where id=grant_row.id;
 insert into audits(account_id,allowance_id,site_url,page_limit,full_access,request_key)
 values(p_account,grant_row.id,p_url,p_pages,grant_row.kind<>'free',p_request) returning id into result;
 return result;
end $$;

-- Credit is issued only by a verified payment webhook. Both receipt and grant
-- commit together; duplicate delivery creates neither duplicate credits nor unlocks.
create function public.grant_payment(p_event text,p_type text,p_account uuid,p_source text,p_kind text,
 p_subscription text,p_start timestamptz,p_end timestamptz,p_unlock uuid default null)
returns boolean language plpgsql security definer set search_path=public as $$
declare n integer; audit_cap integer; page_cap integer;
begin
 if p_kind not in ('audit','solo','agency') then raise exception 'Invalid plan'; end if;
 if p_kind in ('solo','agency') and (p_subscription is null or p_end is null or p_end<=p_start) then raise exception 'Subscription period required'; end if;
 perform 1 from accounts where id=p_account for update;
 if not found then raise exception 'Account missing'; end if;
 insert into stripe_events(event_id,event_type) values(p_event,p_type) on conflict do nothing;
 get diagnostics n=row_count; if n=0 then return false; end if;
 insert into payment_grants(source_key,account_id,kind) values(p_source,p_account,p_kind) on conflict do nothing;
 get diagnostics n=row_count; if n=0 then return false; end if;
 audit_cap=case p_kind when 'audit' then 1 when 'solo' then 3 else 15 end;
 page_cap=case p_kind when 'audit' then 500 when 'solo' then 1000 else 5000 end;
 if p_kind='audit' and p_unlock is not null then
  if not exists(select 1 from audits where id=p_unlock and account_id=p_account and page_limit<=500 and status='complete') then
   raise exception 'Audit is not eligible for unlock';
  end if;
  if exists(select 1 from audits where id=p_unlock and not full_access) then
   update audits set full_access=true where id=p_unlock and account_id=p_account;
  else
   insert into allowances(account_id,source_key,kind,audit_limit,page_limit) values(p_account,p_source,'audit',1,500);
  end if;
 else
  insert into allowances(account_id,source_key,kind,subscription_id,period_start,period_end,audit_limit,page_limit)
  values(p_account,p_source,p_kind,p_subscription,p_start,p_end,audit_cap,page_cap)
  on conflict(source_key) do nothing;
 end if;
 return true;
end $$;
revoke all on function public.provision_account() from public;
revoke all on function public.reserve_audit(uuid,text,integer,uuid) from public,anon,authenticated;
revoke all on function public.grant_payment(text,text,uuid,text,text,text,timestamptz,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.reserve_audit(uuid,text,integer,uuid) to service_role;
grant execute on function public.grant_payment(text,text,uuid,text,text,text,timestamptz,timestamptz,uuid) to service_role;

-- Existing auth users are provisioned when applying to a nonempty project.
insert into public.accounts(id) select id from auth.users on conflict(id) do nothing;
insert into public.allowances(account_id,source_key,kind,audit_limit,page_limit)
select id,'free:'||id,'free',1,100 from public.accounts on conflict(source_key) do nothing;
