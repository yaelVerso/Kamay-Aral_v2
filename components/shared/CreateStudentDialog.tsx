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
import { Plus } from 'lucide-react'
import { createStudentAction } from '@/app/actions/admin'
import { isValidStudentId, STUDENT_ID_HINT, STUDENT_ID_LENGTH } from '@/lib/idNumberPolicy'
import { GRADE_LEVELS } from '@/lib/gradeLevels'

interface TeacherOption {
  id: string
  name: string
  schoolName: string | null
  gradeLevel: number | null
}

interface Props {
  sectionId?: string
  triggerLabel?: string
  teachers?: TeacherOption[]
  /** Hide the "Direct Teacher" picker — used on a teacher's own "My Students" page, where the student is always assigned to themself. */
  allowTeacherPicker?: boolean
}

export default function CreateStudentDialog({ sectionId, triggerLabel = 'Create Student Account', teachers = [], allowTeacherPicker = true }: Props) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [idNumber, setIdNumber] = useState('')
  const [gradeLevel, setGradeLevel] = useState('')
  const [teacherId, setTeacherId] = useState('')
  const [loading, setLoading] = useState(false)

  const gradeLevelNum = gradeLevel ? Number(gradeLevel) : null
  const eligibleTeachers = teachers.filter((t) => t.gradeLevel === null || t.gradeLevel === gradeLevelNum)

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!isValidStudentId(idNumber)) {
      toast.error(STUDENT_ID_HINT)
      return
    }
    setLoading(true)
    try {
      const result = await createStudentAction({
        firstName,
        lastName,
        email,
        idNumber,
        sectionId,
        teacherId: sectionId || !allowTeacherPicker ? undefined : (teacherId || null),
        gradeLevel: sectionId ? undefined : gradeLevelNum,
      })
      if (result.error) {
        toast.error(result.error)
        return
      }
      toast.success(`Invite sent to ${email}`)
      setFirstName(''); setLastName(''); setEmail(''); setIdNumber(''); setGradeLevel(''); setTeacherId(''); setOpen(false)
      router.refresh()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to create student account')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="outline" className="gap-1.5" onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" />
        {triggerLabel}
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create Student Account</DialogTitle>
          <DialogDescription>
            An email invitation will be sent to the address below so the account&apos;s password can be set.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="idNumber">ID Number</Label>
            <Input
              id="idNumber"
              value={idNumber}
              onChange={(e) => setIdNumber(e.target.value.replace(/\D/g, '').slice(0, STUDENT_ID_LENGTH))}
              inputMode="numeric"
              placeholder={STUDENT_ID_HINT}
              required
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="firstName">First Name</Label>
            <Input id="firstName" value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="lastName">Last Name</Label>
            <Input id="lastName" value={lastName} onChange={(e) => setLastName(e.target.value)} required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          {!sectionId && (
            <>
              <div className="space-y-1">
                <Label htmlFor="create-grade">Grade Level</Label>
                <select
                  id="create-grade"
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
              {allowTeacherPicker && (
                <div className="space-y-1">
                  <Label htmlFor="create-direct-teacher">Direct Teacher</Label>
                  <select
                    id="create-direct-teacher"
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
              )}
            </>
          )}
          <DialogFooter>
            <Button type="submit" disabled={loading} className="bg-[var(--brand-secondary)] hover:bg-[var(--brand-secondary-hover)]">
              {loading ? 'Sending invite…' : 'Send Invite'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
