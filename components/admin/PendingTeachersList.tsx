'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { UserRoundCheck, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import ConfirmDialog from '@/components/shared/ConfirmDialog'
import ApproveTeacherDialog from '@/components/admin/ApproveTeacherDialog'
import { rejectTeacherAction } from '@/app/actions/admin'

interface School { id: string; name: string }

interface PendingTeacher {
  id: string
  full_name: string
  email: string
}

export default function PendingTeachersList({ teachers, schools }: { teachers: PendingTeacher[]; schools: School[] }) {
  const router = useRouter()
  const [rejecting, setRejecting] = useState<PendingTeacher | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleReject() {
    if (!rejecting) return
    setLoading(true)
    try {
      await rejectTeacherAction(rejecting.id)
      toast.success(`Rejected registration for ${rejecting.full_name}`)
      setRejecting(null)
      router.refresh()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to reject registration')
    } finally {
      setLoading(false)
    }
  }

  if (teachers.length === 0) return null

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <UserRoundCheck className="h-4 w-4 text-amber-600" />
        <h2 className="font-semibold">Pending Approval ({teachers.length})</h2>
      </div>
      <div className="space-y-2">
        {teachers.map((teacher) => (
          <div key={teacher.id} className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 p-4">
            <div>
              <p className="font-semibold">{teacher.full_name}</p>
              <p className="text-sm text-muted-foreground">{teacher.email}</p>
            </div>
            <div className="flex items-center gap-2">
              <ApproveTeacherDialog teacherId={teacher.id} teacherName={teacher.full_name} schools={schools} />
              <Button variant="outline" size="sm" className="gap-1.5 text-destructive hover:text-destructive" onClick={() => setRejecting(teacher)}>
                <X className="h-4 w-4" />
                Reject
              </Button>
            </div>
          </div>
        ))}
      </div>
      <ConfirmDialog
        open={!!rejecting}
        onOpenChange={(open) => { if (!open) setRejecting(null) }}
        title="Reject registration?"
        description={`Reject and delete the registration submitted by "${rejecting?.full_name}"? This cannot be undone.`}
        confirmLabel="Reject"
        destructive
        loading={loading}
        onConfirm={handleReject}
      />
    </div>
  )
}
