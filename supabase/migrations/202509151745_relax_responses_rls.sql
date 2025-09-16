-- Relax RLS for public submissions (demo)
-- Allow public select/update on survey_responses so client can set submitted_at and answers policy subquery can resolve

alter table if exists public.survey_responses enable row level security;

drop policy if exists responses_public_select_by_id on public.survey_responses;
create policy responses_public_select_by_id on public.survey_responses
  for select using (true);

drop policy if exists responses_public_update_by_id on public.survey_responses;
create policy responses_public_update_by_id on public.survey_responses
  for update using (true) with check (true);
