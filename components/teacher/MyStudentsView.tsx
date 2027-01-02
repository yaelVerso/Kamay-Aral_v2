'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Separator } from '@/components/ui/separator'
import CreateStudentDialog from '@/components/shared/CreateStudentDialog'
import AddExistingStudentToTeacherDialog from '@/components/teacher/AddExistingStudentToTeacherDialog'
import RemoveFromTeacherButton from '@/components/teacher/RemoveFromTeacherButton'
import StudentGradeLevelSelect from '@/components/teacher/StudentGradeLevelSelect'
import SectionPerformanceList, { type ModuleOption } from '@/components/shared/SectionPerformanceList'
import { cn } from '@/lib/utils'

interface StudentRow {
  id: string
  full_name: string
  grade_level: number | null
  avg: number | null
  trend?: 'up' | 'down' | null
  completedCount?: number
  is_active?: boolean
}

interface Attempt {
  student_id: string
  submodule_id: string
  score: number | null
  total: number | null
  submitted_at: string
}

interface Props {
  students: StudentRow[]
  attempts: Attempt[]
  enabledSubmoduleIds: string[]
  modules: ModuleOption[]
  /** Base path a student's id is appended to, e.g. "/teacher/my-students" — not a function: this is a Client Component, and functions can't cross the server/client boundary as props. */
  studentHrefBase: string
}

type GradeFilter = 'all' | 'unset' | number

export default function MyStudentsView({ students, attempts, enabledSubmoduleIds, modules, studentHrefBase }: Props) {
  const [gradeFilter, setGradeFilter] = useState<GradeFilter>('all')

  const gradeOptions = useMemo(() => {
    const present = new Set(students.map((s) => s.grade_level))
    return [...present].sort((a, b) => (a ?? -1) - (b ?? -1))
  }, [students])

  const filteredStudents = useMemo(() => {
    if (gradeFilter === 'all') return students
    if (gradeFilter === 'unset') return students.filter((s) => s.grade_level === null)
    return students.filter((s) => s.grade_level === gradeFilter)
  }, [students, gradeFilter])

  const filteredStudentIds = useMemo(() => new Set(filteredStudents.map((s) => s.id)), [filteredStudents])
  const filteredAttempts = useMemo(() => attempts.filter((a) => filteredStudentIds.has(a.student_id)), [attempts, filteredStudentIds])

  return (
    <>
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="font-semibold">Students ({filteredStudents.length}{gradeFilter !== 'all' ? ` of ${students.length}` : ''})</h2>
          {gradeOptions.length > 1 && (
            <select
              value={gradeFilter === 'all' ? 'all' : gradeFilter === 'unset' ? 'unset' : String(gradeFilter)}
              onChange={(e) => setGradeFilter(e.target.value === 'all' ? 'all' : e.target.value === 'unset' ? 'unset' : Number(e.target.value))}
              className="rounded-md border border-input bg-transparent px-2 py-1 text-sm"
            >
              <option value="all">All grades</option>
              {gradeOptions.map((g) => (
                <option key={g ?? 'unset'} value={g === null ? 'unset' : g}>{g === null ? 'Unset' : `Grade ${g}`}</option>
              ))}
            </select>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <CreateStudentDialog triggerLabel="Create New" allowTeacherPicker={false} />
          <AddExistingStudentToTeacherDialog />
        </div>

        <div className="mt-3 max-h-80 space-y-2 overflow-y-auto">
          {filteredStudents.map((student) => (
            <div
              key={student.id}
              className={cn(
                'flex items-center justify-between rounded-xl border bg-card p-3 shadow-sm',
                student.is_active === false && 'opacity-50 hover:opacity-75',
              )}
            >
              <Link href={`${studentHrefBase}/${student.id}`} className="flex items-center gap-3 flex-1">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--brand-secondary-soft)] text-sm font-bold text-[var(--brand-secondary)]">
                  {student.full_name[0]?.toUpperCase()}
                </div>
                <p className="flex items-center gap-1.5 font-medium">
                  {student.full_name}
                  {student.is_active === false && (
                    <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Deactivated
                    </span>
                  )}
                </p>
              </Link>
              <div className="flex items-center gap-2">
                {student.avg !== null && (
                  <span className={`text-sm font-bold ${student.avg >= 80 ? 'text-emerald-600' : student.avg >= 50 ? 'text-amber-600' : 'text-red-600'}`}>
                    {student.avg}% avg
                  </span>
                )}
                <StudentGradeLevelSelect studentId={student.id} initialGradeLevel={student.grade_level} />
                <RemoveFromTeacherButton studentId={student.id} />
              </div>
            </div>
          ))}
          {filteredStudents.length === 0 && (
            <p className="text-center text-muted-foreground py-4">
              {students.length === 0 ? 'No directly-assigned students yet.' : 'No students in this grade.'}
            </p>
          )}
        </div>
      </div>

      <Separator />

      <div>
        <h2 className="font-semibold mb-1">My Students Performance</h2>
        <p className="text-sm text-muted-foreground mb-3">Ranked by quiz average — lowest first highlights who may need attention.</p>
        <SectionPerformanceList
          students={filteredStudents.map((s) => ({ id: s.id, full_name: s.full_name, href: `${studentHrefBase}/${s.id}`, is_active: s.is_active }))}
          attempts={filteredAttempts}
          enabledSubmoduleIds={enabledSubmoduleIds}
          modules={modules}
        />
      </div>
    </>
  )
}
