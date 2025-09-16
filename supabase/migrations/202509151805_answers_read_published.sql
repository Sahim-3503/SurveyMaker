-- Read answers for published surveys

drop policy if exists answers_read_published on public.survey_answers;
create policy answers_read_published on public.survey_answers
  for select using (exists (
    select 1 from public.surveys s where s.id = survey_id and s.status = 'published'
  ));
