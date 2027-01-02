'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { GRADE_LEVELS } from '@/lib/gradeLevels'
import { setOwnStudentGradeLevelAction } from '@/app/actions/admin'

interface Props {
  studentId: string
  initialGradeLevel: number | null
}

export default function StudentGradeLevelSelect({ studentId, initialGradeLevel }: Props) {
  const router = useRouter()
  const [gradeLevel, setGradeLevel] = useState(initialGradeLevel != null ? String(initialGradeLevel) : '')
  const [loading, setLoading] = useState(false)

  async function handleChange(value: string) {
    const previous = gradeLevel
    setGradeLevel(value)
    setLoading(true)
    try {
      await setOwnStudentGradeLevelAction({ studentId, gradeLevel: value ? Number(value) : null })
      router.refresh()
    } catch (err: unknown) {
      setGradeLevel(previous)
      toast.error(err instanceof Error ? err.message : 'Failed to update grade level')
    } finally {
      setLoading(false)
    }
  }

  return (
    <select
      value={gradeLevel}
      onChange={(e) => handleChange(e.target.value)}
      disabled={loading}
      className="rounded-md border border-input bg-transparent px-2 py-1 text-xs disabled:opacity-50"
    >
      <option value="">Unset</option>
      {GRADE_LEVELS.map((g) => (
        <option key={g} value={g}>Grade {g}</option>
      ))}
    </select>
  )
}
