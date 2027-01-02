'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { UserMinus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import ConfirmDialog from '@/components/shared/ConfirmDialog'
import { removeStudentFromTeacherAction } from '@/app/actions/admin'

export default function RemoveFromTeacherButton({ studentId }: { studentId: string }) {
  const [loading, setLoading] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const router = useRouter()

  async function handleRemove() {
    setLoading(true)
    try {
      await removeStudentFromTeacherAction(studentId)
      toast.success('Student unassigned')
      router.refresh()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to unassign student')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setConfirmOpen(true)}
        disabled={loading}
        className="h-7 gap-1 text-xs text-muted-foreground hover:text-destructive"
      >
        <UserMinus className="h-3 w-3" />
        Remove
      </Button>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Unassign student?"
        description="Remove this student from your direct students? Their account will not be deleted, and they'll return to the unassigned pool."
        confirmLabel="Unassign"
        loading={loading}
        onConfirm={handleRemove}
      />
    </>
  )
}
