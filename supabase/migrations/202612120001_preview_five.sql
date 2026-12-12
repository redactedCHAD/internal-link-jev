-- Show five actual suggestions; all additional copy stays behind RLS.
-- Dashboard summaries and placeholder rows never contain hidden source copy.
begin;
drop policy if exists visible_suggestions on public.audit_suggestions;
create policy visible_suggestions on public.audit_suggestions for select to authenticated using(exists(
 select 1 from public.audits a where a.id=audit_id and a.account_id=auth.uid()
 and a.status='complete' and (rank<=5 or a.full_access)
));
commit;
