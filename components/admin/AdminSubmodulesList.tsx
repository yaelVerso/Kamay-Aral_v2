'use client'

import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ListChecks } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import EditAdminSubmoduleDialog from '@/components/admin/EditAdminSubmoduleDialog'
import ReorderableList from '@/components/admin/ReorderableList'
import { createClient } from '@/lib/supabase/client'
import { persistOrder } from '@/lib/reorder'
import { toast } from 'sonner'

interface SubmoduleRow {
  id: string
  title: string
  short_title: string
  is_active: boolean
  signCount: number
}

interface Props {
  moduleId: string
  submodules: SubmoduleRow[]
}

export default function AdminSubmodulesList({ moduleId, submodules }: Props) {
  const router = useRouter()

  async function handleReorder(ordered: SubmoduleRow[]) {
    try {
      await persistOrder(createClient(), 'admin_submodules', ordered.map((s) => s.id))
      router.refresh()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save new order')
      router.refresh()
    }
  }

  if (submodules.length === 0) {
    return <p className="text-center text-muted-foreground py-6">No sub-modules yet. Create one above.</p>
  }

  return (
    <ReorderableList
      items={submodules}
      onReorder={handleReorder}
      renderItem={(sm, dragHandle) => (
        <div className={`flex items-center gap-2 rounded-xl border bg-card p-4 shadow-sm hover:shadow-md transition-shadow ${sm.is_active ? '' : 'opacity-60'}`}>
          {dragHandle}
          <Link href={`/admin/modules/${moduleId}/${sm.id}`} className="flex flex-1 items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted">
                <ListChecks className="h-4 w-4 text-muted-foreground" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-medium">{sm.title}</p>
                  {!sm.is_active && <Badge variant="secondary">Archived</Badge>}
                </div>
                <p className="text-sm text-muted-foreground">{sm.signCount} sign{sm.signCount === 1 ? '' : 's'}</p>
              </div>
            </div>
            <span className="text-muted-foreground ml-1">›</span>
          </Link>
          <div className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
            <EditAdminSubmoduleDialog submoduleId={sm.id} initialTitle={sm.title} initialShortTitle={sm.short_title} />
          </div>
        </div>
      )}
    />
  )
}
