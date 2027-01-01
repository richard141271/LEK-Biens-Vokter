import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STAFF_ROLES = ['bk_instructor', 'bk_course_admin', 'bk_certifier'];

/**
 * Akademi-administrasjon. Alle handlinger krever akademi-staff (eller admin).
 * Bruker service-role-klient fordi instruktører (ikke-admin) ikke kan lese
 * andre brukeres profiler via RLS.
 */
async function getStaffUser(): Promise<{ id: string } | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();
  if (profile?.role === 'admin') return { id: user.id };

  const { data: roles } = await admin
    .from('user_roles')
    .select('role_key')
    .eq('user_id', user.id)
    .in('role_key', STAFF_ROLES);
  if (Array.isArray(roles) && roles.length > 0) return { id: user.id };

  return null;
}

export async function POST(request: NextRequest) {
  const staff = await getStaffUser();
  if (!staff) {
    return NextResponse.json({ error: 'Ikke tilgang' }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const action = String(body?.action || '');
  const admin = createAdminClient();

  try {
    switch (action) {
      case 'search-users': {
        const q = String(body?.q || '').trim();
        if (q.length < 2) return NextResponse.json({ users: [] });
        const { data } = await admin
          .from('profiles')
          .select('id, full_name')
          .ilike('full_name', `%${q}%`)
          .limit(15);
        return NextResponse.json({ users: data || [] });
      }

      case 'list-enrollments': {
        const courseId = String(body?.courseId || '');
        const { data: enrollments } = await admin
          .from('bk_enrollments')
          .select('*')
          .eq('course_id', courseId)
          .order('enrolled_at', { ascending: false });
        const rows = (enrollments || []) as any[];
        const ids = Array.from(new Set(rows.map((r) => r.user_id)));
        let names: Record<string, string> = {};
        if (ids.length) {
          const { data: profiles } = await admin.from('profiles').select('id, full_name').in('id', ids);
          names = Object.fromEntries((profiles || []).map((p: any) => [p.id, p.full_name || '']));
        }
        return NextResponse.json({
          enrollments: rows.map((r) => ({ ...r, student_name: names[r.user_id] || 'Ukjent elev' })),
        });
      }

      case 'enroll': {
        const courseId = String(body?.courseId || '');
        const userId = String(body?.userId || '');
        const accessType = ['paid', 'admin_grant', 'pilot'].includes(String(body?.accessType))
          ? String(body.accessType)
          : 'admin_grant';
        if (!courseId || !userId) {
          return NextResponse.json({ error: 'Mangler courseId eller userId' }, { status: 400 });
        }
        const { error } = await admin
          .from('bk_enrollments')
          .upsert(
            { course_id: courseId, user_id: userId, access_type: accessType, status: 'active', instructor_id: staff.id },
            { onConflict: 'course_id,user_id' }
          );
        if (error) throw error;
        return NextResponse.json({ ok: true });
      }

      case 'set-enrollment-status': {
        const enrollmentId = String(body?.enrollmentId || '');
        const status = ['active', 'completed', 'withdrawn'].includes(String(body?.status))
          ? String(body.status)
          : 'active';
        const { error } = await admin
          .from('bk_enrollments')
          .update({ status, completed_at: status === 'completed' ? new Date().toISOString() : null })
          .eq('id', enrollmentId);
        if (error) throw error;
        return NextResponse.json({ ok: true });
      }

      case 'list-submissions': {
        const courseId = String(body?.courseId || '');
        // Finn alle påmeldinger i kurset, deretter innleveringer.
        const { data: enrs } = await admin.from('bk_enrollments').select('id, user_id').eq('course_id', courseId);
        const enrollmentIds = (enrs || []).map((e: any) => e.id);
        if (enrollmentIds.length === 0) return NextResponse.json({ submissions: [] });

        const { data: subs } = await admin
          .from('bk_assignment_submissions')
          .select('*, bk_assignments!inner(title, lesson_id)')
          .in('enrollment_id', enrollmentIds)
          .order('submitted_at', { ascending: false });
        const rows = (subs || []) as any[];
        const userByEnrollment = Object.fromEntries((enrs || []).map((e: any) => [e.id, e.user_id]));
        const userIds = Array.from(new Set(Object.values(userByEnrollment)));
        let names: Record<string, string> = {};
        if (userIds.length) {
          const { data: profiles } = await admin.from('profiles').select('id, full_name').in('id', userIds);
          names = Object.fromEntries((profiles || []).map((p: any) => [p.id, p.full_name || '']));
        }
        return NextResponse.json({
          submissions: rows.map((r) => ({
            ...r,
            assignment_title: r.bk_assignments?.title || 'Oppgave',
            student_name: names[userByEnrollment[r.enrollment_id]] || 'Ukjent elev',
          })),
        });
      }

      case 'review': {
        const submissionId = String(body?.submissionId || '');
        const status = ['pending', 'approved', 'rejected'].includes(String(body?.status))
          ? String(body.status)
          : 'approved';
        const feedback = body?.feedback != null ? String(body.feedback) : null;
        const { error } = await admin
          .from('bk_assignment_submissions')
          .update({
            status,
            feedback,
            reviewed_by: staff.id,
            reviewed_at: new Date().toISOString(),
          })
          .eq('id', submissionId);
        if (error) throw error;
        return NextResponse.json({ ok: true });
      }

      case 'issue-diploma': {
        const enrollmentId = String(body?.enrollmentId || '');
        const place = body?.place != null ? String(body.place) : null;
        const signedBy = body?.signedBy != null ? String(body.signedBy) : null;
        const { data, error } = await admin.rpc('bk_issue_diploma', {
          p_enrollment_id: enrollmentId,
          p_issued_by: staff.id,
          p_place: place,
          p_signed_by: signedBy,
        });
        if (error) throw error;
        return NextResponse.json({ ok: true, diplomaId: data });
      }

      case 'list-diplomas': {
        const courseId = String(body?.courseId || '');
        const { data: enrs } = await admin.from('bk_enrollments').select('id, user_id').eq('course_id', courseId);
        const enrollmentIds = (enrs || []).map((e: any) => e.id);
        if (enrollmentIds.length === 0) return NextResponse.json({ diplomas: [] });
        const { data: diplomas } = await admin
          .from('bk_diplomas')
          .select('*')
          .in('enrollment_id', enrollmentIds)
          .order('issued_at', { ascending: false });
        return NextResponse.json({ diplomas: diplomas || [] });
      }

      case 'set-course-status': {
        const courseId = String(body?.courseId || '');
        const status = ['draft', 'published', 'archived'].includes(String(body?.status))
          ? String(body.status)
          : 'draft';
        const { error } = await admin
          .from('bk_courses')
          .update({ status, published_at: status === 'published' ? new Date().toISOString() : null })
          .eq('id', courseId);
        if (error) throw error;
        return NextResponse.json({ ok: true });
      }

      default:
        return NextResponse.json({ error: 'Ukjent handling' }, { status: 400 });
    }
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Serverfeil' }, { status: 500 });
  }
}
