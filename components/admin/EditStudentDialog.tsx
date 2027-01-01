'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'
import { Pencil } from 'lucide-react'
import { updateStudentAction } from '@/app/actions/admin'
import { isValidStudentId, STUDENT_ID_HINT, STUDENT_ID_LENGTH } from '@/lib/idNumberPolicy'
import { GRADE_LEVELS } from '@/lib/gradeLevels'

interface SectionOption {
  id: string
  name: string
  teacherName: string
}

interface TeacherOption {
  id: string
  name: string
  schoolName: string | null
  gradeLevel: number | null
}

interface Props {
  studentId: string
  firstName: string
  lastName: string
  email: string
  idNumber: string
  sectionId: string | null
  sections: SectionOption[]
  teacherId?: string | null
  gradeLevel?: number | null
  teachers?: TeacherOption[]
}

export default function EditStudentDialog({ studentId, firstName: initialFirst, lastName: initialLast, email: initialEmail, idNumber: initialIdNumber, sectionId: initialSectionId, sections, teacherId: initialTeacherId, gradeLevel: initialGradeLevel, teachers = [] }: Props) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [firstName, setFirstName] = useState(initialFirst)
  const [lastName, setLastName] = useState(initialLast)
  const [email, setEmail] = useState(initialEmail)
  const [idNumber, setIdNumber] = useState(initialIdNumber)
  const [sectionId, setSectionId] = useState(initialSectionId ?? '')
  const [gradeLevel, setGradeLevel] = useState(initialGradeLevel != null ? String(initialGradeLevel) : '')
  const [teacherId, setTeacherId] = useState(initialTeacherId ?? '')
  const [loading, setLoading] = useState(false)

  const gradeLevelNum = gradeLevel ? Number(gradeLevel) : null
  const eligibleTeachers = teachers.filter((t) => t.gradeLevel === null || t.gradeLevel === gradeLevelNum || t.id === teacherId)

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!isValidStudentId(idNumber)) {
      toast.error(STUDENT_ID_HINT)
      return
    }
    setLoading(true)
    try {
      const result = await updateStudentAction({
        studentId,
        firstName,
        lastName,
        email,
        idNumber,
        sectionId: sectionId || null,
        teacherId: teacherId || null,
        gradeLevel: gradeLevelNum,
      })
      if (result.error) {
        toast.error(result.error)
        return
      }
      toast.success('Student account updated')
      setOpen(false)
      router.refresh()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update student account')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="outline" className="gap-1.5" onClick={() => setOpen(true)}>
        <Pencil className="h-4 w-4" />
        Edit
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit Student Account</DialogTitle>
          <DialogDescription>Update this student&apos;s profile information.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSave} className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="edit-idNumber">ID Number</Label>
            <Input
              id="edit-idNumber"
              value={idNumber}
              onChange={(e) => setIdNumber(e.target.value.replace(/\D/g, '').slice(0, STUDENT_ID_LENGTH))}
              inputMode="numeric"
              placeholder={STUDENT_ID_HINT}
              required
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="edit-firstName">First Name</Label>
            <Input id="edit-firstName" value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="edit-lastName">Last Name</Label>
            <Input id="edit-lastName" value={lastName} onChange={(e) => setLastName(e.target.value)} required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="edit-email">Email</Label>
            <Input id="edit-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="edit-section">Section</Label>
            <select
              id="edit-section"
              value={sectionId}
              onChange={(e) => setSectionId(e.target.value)}
              className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm"
            >
              <option value="">Unassigned</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>{s.name} — {s.teacherName}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="edit-grade">Grade Level</Label>
            <select
              id="edit-grade"
              value={gradeLevel}
              onChange={(e) => { setGradeLevel(e.target.value); setTeacherId('') }}
              className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm"
            >
              <option value="">Unset</option>
              {GRADE_LEVELS.map((g) => (
                <option key={g} value={g}>Grade {g}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="edit-direct-teacher">Direct Teacher</Label>
            <select
              id="edit-direct-teacher"
              value={teacherId}
              onChange={(e) => setTeacherId(e.target.value)}
              disabled={!gradeLevel}
              className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm disabled:opacity-50"
            >
              <option value="">None</option>
              {eligibleTeachers.map((t) => (
                <option key={t.id} value={t.id}>{t.name}{t.schoolName ? ` — ${t.schoolName}` : ''}</option>
              ))}
            </select>
            {!gradeLevel && <p className="text-xs text-muted-foreground">Set a grade level first — only teachers who already teach that grade (or have none yet) are shown.</p>}
          </div>
          <DialogFooter>
            <Button type="submit" disabled={loading} className="bg-[var(--brand-secondary)] hover:bg-[var(--brand-secondary-hover)]">
              {loading ? 'Saving…' : 'Save Changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
