import { createClient } from '@/lib/supabase/server'
import FacultySearchList from '@/components/admin/FacultySearchList'
import CreateTeacherDialog from '@/components/admin/CreateTeacherDialog'
import ManageSchoolsDialog from '@/components/admin/ManageSchoolsDialog'

export default async function AdminFacultyPage() {
  const supabase = await createClient()

  const [{ data: teachers }, { data: sections }, { data: schools }] = await Promise.all([
    supabase.from('teachers').select('id, full_name, id_number, school_id, is_active').order('full_name'),
    supabase.from('sections').select('teacher_id'),
    supabase.from('schools').select('id, name, is_active').order('name'),
  ])

  const schoolList = (schools ?? []).map((s) => ({ id: s.id, name: s.name, isActive: s.is_active }))
  const schoolNameById = new Map(schoolList.map((s) => [s.id, s.name]))

  const teacherList = (teachers ?? []).map((t) => ({
    id: t.id,
    full_name: t.full_name,
    idNumber: t.id_number,
    isActive: t.is_active,
    sectionCount: sections?.filter((s) => s.teacher_id === t.id).length ?? 0,
    schoolName: t.school_id ? schoolNameById.get(t.school_id) ?? null : null,
  }))

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Faculty Management</h1>
          <p className="text-muted-foreground">All registered teachers.</p>
        </div>
        <div className="flex items-center gap-2">
          <ManageSchoolsDialog schools={schoolList} />
          <CreateTeacherDialog schools={schoolList.filter((s) => s.isActive)} />
        </div>
      </div>

      <FacultySearchList teachers={teacherList} />
    </div>
  )
}
