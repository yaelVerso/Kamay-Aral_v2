import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/types'

// Accepts either the cookie-backed server client or the service-role admin
// client — both are a SupabaseClient<Database> under the hood, and this
// module's callers span both (admin.ts's Server Actions use the admin
// client; page components use the server client).
type SupabaseServerClient = SupabaseClient<Database>

export interface TeacherGradeOption {
  id: string
  name: string
  schoolName: string | null
  gradeLevel: number | null
}

/**
 * Every active+approved teacher, each annotated with the one grade_level
 * their currently assigned students (direct teacher_id, or via one of their
 * sections) already sit at — null if they have none yet, meaning any grade
 * is still open for them. Used to filter the "assign directly to a teacher"
 * picker down to teachers compatible with the grade being assigned — the
 * business rule (confirmed with the admin) is one teacher handles one grade
 * at a time, across as many sections/direct students as they're given.
 */
export async function getTeacherGradeOptions(supabase: SupabaseServerClient): Promise<TeacherGradeOption[]> {
  const [{ data: teachers }, { data: schools }, { data: sections }, { data: students }] = await Promise.all([
    supabase.from('teachers').select('id, full_name, school_id').eq('is_active', true).eq('is_approved', true).order('full_name'),
    supabase.from('schools').select('id, name'),
    supabase.from('sections').select('id, teacher_id'),
    supabase.from('students').select('section_id, teacher_id, grade_level').not('grade_level', 'is', null),
  ])

  const schoolNameById = new Map((schools ?? []).map((s) => [s.id, s.name]))
  const sectionTeacherById = new Map((sections ?? []).map((s) => [s.id, s.teacher_id]))

  const gradeByTeacherId = new Map<string, number>()
  for (const student of students ?? []) {
    if (student.grade_level == null) continue
    const teacherId = student.teacher_id ?? (student.section_id ? sectionTeacherById.get(student.section_id) : null)
    if (teacherId && !gradeByTeacherId.has(teacherId)) gradeByTeacherId.set(teacherId, student.grade_level)
  }

  return (teachers ?? []).map((t) => ({
    id: t.id,
    name: t.full_name,
    schoolName: t.school_id ? schoolNameById.get(t.school_id) ?? null : null,
    gradeLevel: gradeByTeacherId.get(t.id) ?? null,
  }))
}

/**
 * Null if assigning `gradeLevel` to `teacherId` is fine; otherwise the
 * conflicting grade already on that teacher's other students. Re-checked
 * server-side in createStudentAction/updateStudentAction since the client
 * picker can only filter on what it already knows, not guarantee no race.
 */
export async function findConflictingTeacherGrade(
  supabase: SupabaseServerClient,
  teacherId: string,
  gradeLevel: number,
  excludeStudentId?: string,
): Promise<number | null> {
  const { data: sections } = await supabase.from('sections').select('id').eq('teacher_id', teacherId)
  const sectionIds = (sections ?? []).map((s) => s.id)

  let query = supabase
    .from('students')
    .select('grade_level')
    .not('grade_level', 'is', null)
    .neq('grade_level', gradeLevel)
  query = sectionIds.length > 0
    ? query.or(`teacher_id.eq.${teacherId},section_id.in.(${sectionIds.join(',')})`)
    : query.eq('teacher_id', teacherId)
  if (excludeStudentId) query = query.neq('id', excludeStudentId)

  const { data: conflicting } = await query.limit(1)
  return conflicting?.[0]?.grade_level ?? null
}

export interface DirectStudent {
  id: string
  full_name: string
  grade_level: number | null
  is_active: boolean
}

/** A teacher's flat, section-less students — the "My Students" list. */
export async function getDirectStudentsForTeacher(supabase: SupabaseServerClient, teacherId: string): Promise<DirectStudent[]> {
  const { data } = await supabase
    .from('students')
    .select('id, full_name, grade_level, is_active')
    .eq('teacher_id', teacherId)
    .is('section_id', null)
    .order('full_name')
  return data ?? []
}
