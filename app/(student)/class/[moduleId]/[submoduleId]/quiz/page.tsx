import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getCustomModuleTree } from '@/lib/queries/customContent'
import { getTeacherIdForStudent } from '@/lib/queries/adminContent'
import QuizGate from '@/components/quiz/QuizGate'

interface Props {
  params: Promise<{ moduleId: string; submoduleId: string }>
}

export default async function ClassQuizPage({ params }: Props) {
  const { moduleId, submoduleId } = await params
  const supabase = await createClient()
  const mod = await getCustomModuleTree(supabase, moduleId)
  const submodule = mod?.subModules.find((sm) => sm.id === submoduleId)
  if (!mod || !submodule) notFound()
  if (submodule.items.length < 3) redirect(`/class/${moduleId}`)

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [{ data: student }, teacherId] = await Promise.all([
    supabase.from('students').select('section_id').eq('id', user.id).single(),
    getTeacherIdForStudent(supabase, user.id),
  ])

  if (!student || (!student.section_id && !teacherId)) redirect('/dashboard')

  const settingOrParts = [
    teacherId ? `teacher_id.eq.${teacherId}` : null,
    student.section_id ? `section_id.eq.${student.section_id}` : null,
  ].filter((p): p is string => p !== null)

  const { data: settings } = await supabase
    .from('quiz_settings')
    .select('enabled')
    .eq('submodule_id', submodule.id)
    .or(settingOrParts.join(','))

  if (!settings?.some((s) => s.enabled)) redirect(`/class/${moduleId}`)

  // Check existing active attempt (a reset deactivates the old one,
  // so this only ever sees the current try, not past history)
  const { data: existing } = await supabase
    .from('quiz_attempts')
    .select('id, submitted_at')
    .eq('student_id', user.id)
    .eq('submodule_id', submodule.id)
    .eq('is_active', true)
    .maybeSingle()

  if (existing?.submitted_at) redirect(`/class/${moduleId}`)

  let attemptId = existing?.id
  if (!attemptId) {
    const { data: newAttempt } = await supabase
      .from('quiz_attempts')
      .insert({ student_id: user.id, submodule_id: submodule.id })
      .select('id')
      .single()
    attemptId = newAttempt?.id
  }

  if (!attemptId) redirect(`/class/${moduleId}`)

  return (
    <QuizGate
      module={mod}
      submodule={submodule}
      attemptId={attemptId}
      backHref={`/class/${moduleId}`}
    />
  )
}
