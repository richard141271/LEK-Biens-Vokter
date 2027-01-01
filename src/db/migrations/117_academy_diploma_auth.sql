-- ============================================================
-- Migrasjon 117: LEK-Bieakademiet™ — autorisasjon for diplomutstedelse
-- ============================================================
-- Strammer bk_issue_diploma() slik at KUN akademi-staff (bk_course_admin,
-- bk_instructor, bk_certifier eller admin) kan utstede diplom. Uten denne
-- kunne enhver autentisert bruker kalt RPC-en (den er security definer).
--
-- Additiv: definerer funksjonen på nytt. Ingen data røres.
-- ============================================================

create or replace function public.bk_issue_diploma(
  p_enrollment_id uuid,
  p_issued_by uuid default null,
  p_place text default null,
  p_signed_by text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status jsonb;
  v_id uuid;
  v_number text;
  v_course uuid;
  v_user uuid;
  v_holder text;
  v_title text;
  v_version int;
  v_scope numeric;
  v_practical numeric;
begin
  -- Kun akademi-staff kan utstede diplom.
  if not public.bk_is_staff() then
    raise exception 'Kun kursansvarlig kan utstede diplom';
  end if;

  v_status := public.bk_diploma_status(p_enrollment_id);
  if not coalesce((v_status->>'met')::boolean, false) then
    raise exception 'Diplomkrav ikke oppfylt: %', (v_status->'missing')::text;
  end if;

  select e.course_id, e.user_id into v_course, v_user
  from public.bk_enrollments e where e.id = p_enrollment_id;

  select c.title, c.version, c.total_hours into v_title, v_version, v_scope
  from public.bk_courses c where c.id = v_course;

  select p.full_name into v_holder
  from public.profiles p where p.id = v_user;

  v_practical := coalesce((v_status->>'practical_hours')::numeric, 0);

  v_number := 'LEK-' || to_char(now(), 'YYYY') || '-'
              || lpad(nextval('public.bk_diploma_number_seq')::text, 5, '0');

  insert into public.bk_diplomas (
    enrollment_id, diploma_number, holder_name, course_title, course_version,
    scope_hours, practical_hours, issued_place, signed_by, issued_by
  ) values (
    p_enrollment_id, v_number, v_holder, v_title, v_version,
    v_scope, v_practical, p_place, p_signed_by, coalesce(p_issued_by, auth.uid())
  )
  returning id into v_id;

  update public.bk_enrollments
    set status = 'completed', completed_at = timezone('utc'::text, now())
    where id = p_enrollment_id;

  return v_id;
end;
$$;

grant execute on function public.bk_issue_diploma(uuid, uuid, text, text) to authenticated, service_role;

NOTIFY pgrst, 'reload schema';
