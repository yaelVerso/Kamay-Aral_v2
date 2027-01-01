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
import { Check } from 'lucide-react'
import { approveTeacherAction } from '@/app/actions/admin'
import { isValidTeacherId, TEACHER_ID_HINT, TEACHER_ID_LENGTH } from '@/lib/idNumberPolicy'

interface School { id: string; name: string }

interface Props {
  teacherId: string
  teacherName: string
  schools?: School[]
}

export default function ApproveTeacherDialog({ teacherId, teacherName, schools = [] }: Props) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [idNumber, setIdNumber] = useState('')
  const [schoolId, setSchoolId] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleApprove(e: React.FormEvent) {
    e.preventDefault()
    if (!isValidTeacherId(idNumber)) {
      toast.error(TEACHER_ID_HINT)
      return
    }
    setLoading(true)
    try {
      const result = await approveTeacherAction({ teacherId, idNumber, schoolId: schoolId || null })
      if (result.error) {
        toast.error(result.error)
        return
      }
      toast.success(`${teacherName} approved`)
      setOpen(false)
      router.refresh()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to approve teacher')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button size="sm" className="gap-1.5 bg-emerald-600 hover:bg-emerald-700" onClick={() => setOpen(true)}>
        <Check className="h-4 w-4" />
        Approve
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Approve {teacherName}</DialogTitle>
          <DialogDescription>Assign a school-issued ID number to finish activating this account.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleApprove} className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="approve-idNumber">ID Number</Label>
            <Input
              id="approve-idNumber"
              value={idNumber}
              onChange={(e) => setIdNumber(e.target.value.replace(/\D/g, '').slice(0, TEACHER_ID_LENGTH))}
              inputMode="numeric"
              placeholder={TEACHER_ID_HINT}
              required
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="approve-school">School</Label>
            <select
              id="approve-school"
              value={schoolId}
              onChange={(e) => setSchoolId(e.target.value)}
              className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm"
            >
              <option value="">Unassigned</option>
              {schools.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={loading} className="bg-emerald-600 hover:bg-emerald-700">
              {loading ? 'Approving…' : 'Approve Account'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
