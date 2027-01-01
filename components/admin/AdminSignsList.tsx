'use client'

import { useRouter } from 'next/navigation'
import { Badge } from '@/components/ui/badge'
import AdminSignDialog from '@/components/admin/AdminSignDialog'
import DeleteAdminSignButton from '@/components/admin/DeleteAdminSignButton'
import ArchiveAdminSignButton from '@/components/admin/ArchiveAdminSignButton'
import AdminSignVideoVariationsDialog from '@/components/admin/AdminSignVideoVariationsDialog'
import ReorderableList from '@/components/admin/ReorderableList'
import { createClient } from '@/lib/supabase/client'
import { persistOrder } from '@/lib/reorder'
import { toast } from 'sonner'
import { parseVideoUrl } from '@/lib/videoEmbed'

interface SignRow {
  id: string
  label: string
  label_fil: string | null
  description: string | null
  video_url: string
  image_url: string | null
  accepted_answers: string[]
  is_active: boolean
}

interface Variation {
  id: string
  sign_id: string
  video_url: string
  label: string | null
  order: number
}

interface Props {
  submoduleId: string
  signs: SignRow[]
  variationsFor: (signId: string) => Variation[]
}

export default function AdminSignsList({ submoduleId, signs, variationsFor }: Props) {
  const router = useRouter()

  async function handleReorder(ordered: SignRow[]) {
    try {
      await persistOrder(createClient(), 'admin_signs', ordered.map((s) => s.id))
      router.refresh()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save new order')
      router.refresh()
    }
  }

  if (signs.length === 0) {
    return <p className="text-center text-muted-foreground py-6">No signs yet. Add one above.</p>
  }

  return (
    <ReorderableList
      items={signs}
      onReorder={handleReorder}
      renderItem={(sign, dragHandle) => {
        const parsed = parseVideoUrl(sign.video_url)
        return (
          <div className={`flex items-center justify-between gap-3 rounded-xl border bg-card p-4 shadow-sm ${sign.is_active ? '' : 'opacity-60'}`}>
            {dragHandle}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="font-semibold">{sign.label}</p>
                {sign.label_fil && <span className="text-sm text-muted-foreground">({sign.label_fil})</span>}
                {!sign.is_active && <Badge variant="secondary">Archived</Badge>}
              </div>
              {sign.description && <p className="text-sm text-muted-foreground truncate">{sign.description}</p>}
              <p className="text-xs text-muted-foreground mt-0.5">
                {parsed.source === 'unknown' ? (
                  <span className="text-amber-600">⚠ Video link not recognized (use a YouTube link)</span>
                ) : (
                  <>Video: YouTube</>
                )}
                {sign.accepted_answers?.length > 0 && ` · Accepted answers: ${sign.accepted_answers.join(', ')}`}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <AdminSignVideoVariationsDialog
                signId={sign.id}
                signLabel={sign.label}
                nextOrder={variationsFor(sign.id).length}
                variations={variationsFor(sign.id)}
              />
              <AdminSignDialog submoduleId={submoduleId} nextOrder={signs.length} editingSign={sign} />
              <ArchiveAdminSignButton signId={sign.id} signLabel={sign.label} isActive={sign.is_active} />
              <DeleteAdminSignButton signId={sign.id} signLabel={sign.label} />
            </div>
          </div>
        )
      }}
    />
  )
}
