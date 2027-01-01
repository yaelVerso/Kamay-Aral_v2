import { createClient } from '@/lib/supabase/server'
import StudentSearchList from '@/components/admin/StudentSearchList'
import CreateStudentDialog from '@/components/shared/CreateStudentDialog'
import { getTeacherGradeOptions } from '@/lib/queries/teacherAssignments'

export default async function AdminStudentsPage() {
  const supabase = await createClient()

  const { data: students } = await supabase
    .from('students')
    .select('id, full_name, email, id_number, section_id, teacher_id, is_active')
    .order('full_name')

  const sectionIds = [...new Set((students ?? []).map((s) => s.section_id).filter((id): id is string => !!id))]
  const { data: sections } = sectionIds.length > 0
    ? await supabase.from('sections').select('id, name, teacher_id').in('id', sectionIds)
    : { data: [] }

  const directTeacherIds = (students ?? []).map((s) => s.teacher_id).filter((id): id is string => !!id)
  const teacherIds = [...new Set([...(sections ?? []).map((s) => s.teacher_id), ...directTeacherIds])]
  const { data: teachers } = teacherIds.length > 0
    ? await supabase.from('teachers').select('id, full_name, school_id').in('id', teacherIds)
    : { data: [] }

  const schoolIds = [...new Set((teachers ?? []).map((t) => t.school_id).filter((id): id is string => !!id))]
  const { data: schools } = schoolIds.length > 0
    ? await supabase.from('schools').select('id, name').in('id', schoolIds)
    : { data: [] }

  function sectionName(sectionId: string | null) {
    if (!sectionId) return null
    return sections?.find((s) => s.id === sectionId)?.name ?? null
  }

  // A student's school is derived from their teacher — either the section's
  // teacher, or (now that students can bypass sections) their own direct
  // teacher_id.
  function schoolNameFor(student: { section_id: string | null; teacher_id: string | null }) {
    const effectiveTeacherId = student.teacher_id ?? (student.section_id ? sections?.find((s) => s.id === student.section_id)?.teacher_id : null)
    if (!effectiveTeacherId) return null
    const teacher = teachers?.find((t) => t.id === effectiveTeacherId)
    if (!teacher?.school_id) return null
    return schools?.find((sc) => sc.id === teacher.school_id)?.name ?? null
  }

  const studentList = (students ?? []).map((s) => ({
    id: s.id,
    full_name: s.full_name,
    email: s.email,
    idNumber: s.id_number,
    sectionName: sectionName(s.section_id),
    schoolName: schoolNameFor(s),
    isActive: s.is_active,
  }))

  const teacherOptions = await getTeacherGradeOptions(supabase)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Student Registry</h1>
          <p className="text-muted-foreground">All registered students.</p>
        </div>
        <CreateStudentDialog teachers={teacherOptions} />
      </div>

      <StudentSearchList students={studentList} />
    </div>
  )
}
