import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { getStudentProgress } from '@/lib/queries/student-progress'
import { getReportableModulesForTeacherDirect, getPickableModulesForTeacherDirect } from '@/lib/queries/reportModules'
import StudentProgressView from '@/components/shared/StudentProgressView'
import StudentInfoCard from '@/components/shared/StudentInfoCard'
import GenerateReportButton from '@/components/shared/GenerateReportButton'
import StudentProgressReportButton from '@/components/shared/StudentProgressReportButton'

interface Props { params: Promise<{ studentId: string }> }

export default async function MyStudentDetailPage({ params }: Props) {
  const { studentId } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: student } = await supabase
    .from('students')
    .select('id, full_name, id_number, email, grade_level')
    .eq('id', studentId)
    .eq('teacher_id', user!.id)
    .is('section_id', null)
    .single()
  if (!student) notFound()

  const [{ learnProgress, attempts, answers, practiceAnswers }, allModules, pickableModules] = await Promise.all([
    getStudentProgress(supabase, studentId),
    getReportableModulesForTeacherDirect(supabase, user!.id, student.grade_level),
    getPickableModulesForTeacherDirect(supabase, user!.id, student.grade_level),
  ])

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <Link
            href="/teacher/my-students"
            className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-2"
          >
            <ChevronLeft className="h-4 w-4" /> My Students
          </Link>
          <h1 className="text-2xl font-bold">{student.full_name}</h1>
        </div>
        <div className="flex items-center gap-2">
          <GenerateReportButton studentId={studentId} studentName={student.full_name} sectionName={null} modules={pickableModules} />
          <StudentProgressReportButton studentId={studentId} studentName={student.full_name} sectionName={null} modules={pickableModules} />
        </div>
      </div>

      <StudentInfoCard idNumber={student.id_number} email={student.email} sectionName={null} gradeLevel={student.grade_level} />

      <StudentProgressView
        studentName={student.full_name}
        sectionId={null}
        sectionName={null}
        modules={allModules}
        learnProgress={learnProgress}
        attempts={attempts}
        answers={answers}
        practiceAnswers={practiceAnswers}
      />
    </div>
  )
}
