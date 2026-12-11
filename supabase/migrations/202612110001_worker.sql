-- Service-only leased jobs. Completion and quota reconciliation commit together.
alter table public.audits add column lease_token uuid, add column lease_until timestamptz,
 add column attempts integer not null default 0, add column charge_reconciled boolean not null default false,
 add column crawl_summary jsonb;

create function public.fail_audit(p_audit uuid,p_lease uuid,p_message text)
returns boolean language plpgsql security definer set search_path=public as $$
declare job audits;
begin
 select * into job from audits where id=p_audit for update;
 if not found or job.status<>'running' or job.lease_token is distinct from p_lease then return false; end if;
 if not job.charge_reconciled and job.allowance_id is not null then
  update allowances set audits_used=greatest(0,audits_used-1),pages_reserved=greatest(0,pages_reserved-job.page_limit) where id=job.allowance_id;
 end if;
 update audits set status='failed',error_message=left(p_message,300),charge_reconciled=true,lease_token=null,lease_until=null,completed_at=now() where id=job.id;
 return true;
end $$;

create function public.claim_audit() returns setof public.audits
language plpgsql security definer set search_path=public as $$
declare job audits;
begin
 -- Exhausted abandoned jobs release their reservations exactly once.
 for job in select * from audits where status='running' and lease_until<now() and attempts>=3 for update skip locked loop
  perform fail_audit(job.id,job.lease_token,'The worker could not complete this scan. Your scan credit was restored.');
 end loop;
 select * into job from audits where status='queued' or (status='running' and lease_until<now() and attempts<3)
 order by created_at for update skip locked limit 1;
 if not found then return; end if;
 return query update audits set status='running',lease_token=gen_random_uuid(),lease_until=now()+interval '90 seconds',attempts=attempts+1,error_message=null
 where id=job.id returning *;
end $$;

create function public.heartbeat_audit(p_audit uuid,p_lease uuid) returns boolean
language plpgsql security definer set search_path=public as $$
begin
 update audits set lease_until=now()+interval '90 seconds'
 where id=p_audit and status='running' and lease_token=p_lease and lease_until>now();
 return found;
end $$;

create function public.complete_audit(p_audit uuid,p_lease uuid,p_pages integer,p_decisions integer,p_suggestions jsonb,p_artifacts jsonb,p_summary jsonb)
returns boolean language plpgsql security definer set search_path=public as $$
declare job audits; item jsonb; pos integer=0;
begin
 select * into job from audits where id=p_audit for update;
 if not found or job.status<>'running' or job.lease_token is distinct from p_lease or job.lease_until<=now() then return false; end if;
 if p_pages<1 or p_pages>job.page_limit or p_decisions<0 or jsonb_typeof(p_suggestions)<>'array' or jsonb_typeof(p_artifacts)<>'array' then raise exception 'Invalid completion'; end if;
 if jsonb_array_length(p_artifacts)<>3 then raise exception 'Three output files required'; end if;
 for item in select value from jsonb_array_elements(p_suggestions) loop
  pos=pos+1;
  insert into audit_suggestions(audit_id,rank,source_url,target_url,anchor,paragraph,scores)
  values(job.id,pos,item->>'source',item->>'target',item->>'anchor',item->>'text',coalesce(item->'scores','{}'));
 end loop;
 for item in select value from jsonb_array_elements(p_artifacts) loop
  if (item->>'object_path') not like job.account_id||'/'||job.id||'/'||p_lease||'/%' then raise exception 'Wrong output path'; end if;
  insert into audit_artifacts(audit_id,kind,object_path,filename,bytes)
  values(job.id,item->>'kind',item->>'object_path',item->>'filename',(item->>'bytes')::bigint);
 end loop;
 if not job.charge_reconciled and job.allowance_id is not null then
  update allowances set pages_reserved=greatest(0,pages_reserved-(job.page_limit-p_pages)) where id=job.allowance_id;
 end if;
 update audits set status='complete',page_count=p_pages,decision_count=p_decisions,suggestion_count=pos,crawl_summary=p_summary,
 completed_at=now(),charge_reconciled=true,lease_token=null,lease_until=null where id=job.id;
 return true;
end $$;

drop policy visible_suggestions on public.audit_suggestions;
create policy visible_suggestions on public.audit_suggestions for select to authenticated using(exists(
 select 1 from public.audits a where a.id=audit_id and a.account_id=auth.uid() and a.status='complete' and (rank<=3 or a.full_access)
));
drop policy paid_artifacts on public.audit_artifacts;
create policy paid_artifacts on public.audit_artifacts for select to authenticated using(exists(
 select 1 from public.audits a where a.id=audit_id and a.account_id=auth.uid() and a.status='complete' and a.full_access
));
revoke all on function public.claim_audit(),public.fail_audit(uuid,uuid,text),public.heartbeat_audit(uuid,uuid),public.complete_audit(uuid,uuid,integer,integer,jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.claim_audit(),public.fail_audit(uuid,uuid,text),public.heartbeat_audit(uuid,uuid),public.complete_audit(uuid,uuid,integer,integer,jsonb,jsonb,jsonb) to service_role;
