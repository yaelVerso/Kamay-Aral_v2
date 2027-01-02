import { createClient } from '@/lib/supabase/server'
import type { ModuleOption } from '@/components/shared/SectionPerformanceList'
import MyStudentsView from '@/components/teacher/MyStudentsView'
import GenerateMyStudentsReportButton from '@/components/teacher/GenerateMyStudentsReportButton'
import MyStudentsProgressReportButton from '@/components/teacher/MyStudentsProgressReportButton'
import { getDirectStudentsForTeacher } from '@/lib/queries/teacherAssignments'
import { getCustomModulesForTeacherDirect } from '@/lib/queries/customContent'
import { getPickableModulesForTeacherDirect } from '@/lib/queries/reportModules'
import { getAllAdminModules, matchesGrade } from '@/lib/queries/adminContent'

export default async function MyStudentsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const [students, { data: quizSettings }, customModules, adminModules, pickableModules] = await Promise.all([
    getDirectStudentsForTeacher(supabase, user!.id),
    supabase.from('quiz_settings').select('submodule_id, enabled').eq('teacher_id', user!.id),
    getCustomModulesForTeacherDirect(supabase, user!.id),
    getAllAdminModules(supabase),
    getPickableModulesForTeacherDirect(supabase, user!.id),
  ])

  function isEnabled(submoduleId: string) {
    return quizSettings?.find((q) => q.submodule_id === submoduleId)?.enabled ?? false
  }

  const studentIds = students.map((s) => s.id)
  const { data: rawAttempts } = studentIds.length > 0
    ? await supabase
        .from('quiz_attempts')
        .select('student_id, submodule_id, score, total, submitted_at')
        .in('student_id', studentIds)
        .not('submitted_at', 'is', null)
    : { data: [] }

  const latestBySlot = new Map<string, NonNullable<typeof rawAttempts>[number]>()
  for (const a of rawAttempts ?? []) {
    const key = `${a.student_id}::${a.submodule_id}`
    const existing = latestBySlot.get(key)
    if (!existing || new Date(a.submitted_at!).getTime() > new Date(existing.submitted_at!).getTime()) {
      latestBySlot.set(key, a)
    }
  }

  const existingSubmoduleIds = new Set([
    ...customModules.flatMap((mod) => mod.subModules.map((sm) => sm.id)),
    ...adminModules.flatMap((mod) => mod.subModules.map((sm) => sm.id)),
  ])
  // Which admin module (and its grade_level) each submodule belongs to — custom
  // submodules are absent from this map and always pass the grade check below,
  // since custom content has no grade concept.
  const adminGradeBySubmoduleId = new Map(
    adminModules.flatMap((mod) => mod.subModules.map((sm) => [sm.id, mod.grade_level] as const)),
  )
  const gradeLevelByStudentId = new Map(students.map((s) => [s.id, s.grade_level] as const))

  const attempts = [...latestBySlot.values()].filter((a) => {
    if (!existingSubmoduleIds.has(a.submodule_id)) return false
    const moduleGradeLevel = adminGradeBySubmoduleId.get(a.submodule_id)
    if (moduleGradeLevel === undefined) return true
    return matchesGrade(moduleGradeLevel, gradeLevelByStudentId.get(a.student_id))
  })

  const enabledSubmoduleIds = [
    ...customModules.flatMap((mod) => mod.subModules.filter((sm) => isEnabled(sm.id)).map((sm) => sm.id)),
    ...adminModules.flatMap((mod) => mod.subModules.filter((sm) => isEnabled(sm.id)).map((sm) => sm.id)),
  ]

  const moduleOptions: ModuleOption[] = [
    ...customModules.map((mod) => ({ id: mod.id, title: mod.title, icon: mod.icon, subModuleIds: mod.subModules.map((sm) => sm.id), source: 'teacher' as const })),
    ...adminModules.map((mod) => ({ id: mod.id, title: mod.title, icon: mod.icon, subModuleIds: mod.subModules.map((sm) => sm.id), source: 'admin' as const })),
  ]

  function buildRow(student: { id: string; full_name: string; grade_level: number | null; is_active: boolean }) {
    const studentAttempts = attempts
      .filter((a) => a.student_id === student.id)
      .sort((a, b) => new Date(a.submitted_at!).getTime() - new Date(b.submitted_at!).getTime())
    const percents = studentAttempts.map((a) => (a.total ? (a.score ?? 0) / a.total * 100 : 0))
    const avg = percents.length > 0 ? Math.round(percents.reduce((sum, p) => sum + p, 0) / percents.length) : null

    let trend: 'up' | 'down' | null = null
    if (percents.length >= 2) {
      const latest = percents[percents.length - 1]
      const priorAvg = percents.slice(0, -1).reduce((sum, p) => sum + p, 0) / (percents.length - 1)
      if (latest > priorAvg) trend = 'up'
      else if (latest < priorAvg) trend = 'down'
    }

    return { id: student.id, full_name: student.full_name, grade_level: student.grade_level, avg, trend, completedCount: studentAttempts.length, is_active: student.is_active }
  }

  const studentRows = students.map(buildRow)

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">My Students</h1>
          <p className="text-sm text-muted-foreground mt-1">Students assigned directly to you, without a section.</p>
        </div>
        <div className="flex items-center gap-2">
          <GenerateMyStudentsReportButton modules={pickableModules} />
          <MyStudentsProgressReportButton modules={pickableModules} />
        </div>
      </div>

      <MyStudentsView
        students={studentRows}
        attempts={attempts.map((a) => ({ ...a, submitted_at: a.submitted_at! }))}
        enabledSubmoduleIds={enabledSubmoduleIds}
        modules={moduleOptions}
        studentHref={(studentId) => `/teacher/my-students/${studentId}`}
      />
    </div>
  )
}
