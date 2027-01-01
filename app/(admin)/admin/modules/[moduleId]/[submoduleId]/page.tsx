import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import AdminSignDialog from '@/components/admin/AdminSignDialog'
import DeleteAdminSubmoduleButton from '@/components/admin/DeleteAdminSubmoduleButton'
import ArchiveAdminSubmoduleButton from '@/components/admin/ArchiveAdminSubmoduleButton'
import AdminSignsCsvImportDialog from '@/components/admin/AdminSignsCsvImportDialog'
import AdminSignsCsvExportButton from '@/components/admin/AdminSignsCsvExportButton'
import AdminSignsList from '@/components/admin/AdminSignsList'
import { Badge } from '@/components/ui/badge'

interface Props { params: Promise<{ moduleId: string; submoduleId: string }> }

export default async function AdminSubmoduleDetailPage({ params }: Props) {
  const { moduleId, submoduleId } = await params
  const supabase = await createClient()

  const { data: mod } = await supabase
    .from('admin_modules')
    .select('id, title')
    .eq('id', moduleId)
    .single()
  if (!mod) notFound()

  const { data: submodule } = await supabase
    .from('admin_submodules')
    .select('id, title, short_title, is_active')
    .eq('id', submoduleId)
    .eq('module_id', moduleId)
    .single()
  if (!submodule) notFound()

  const { data: signs } = await supabase
    .from('admin_signs')
    .select('id, label, label_fil, description, video_url, image_url, accepted_answers, order, is_active')
    .eq('submodule_id', submoduleId)
    .order('order')

  const signIds = (signs ?? []).map((s) => s.id)
  const { data: variations } = signIds.length > 0
    ? await supabase.from('admin_sign_videos').select('id, sign_id, video_url, label, order').in('sign_id', signIds).order('order')
    : { data: [] }

  function variationsFor(signId: string) {
    return (variations ?? []).filter((v) => v.sign_id === signId)
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/admin/modules/${moduleId}`} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-2">
          <ChevronLeft className="h-4 w-4" /> {mod.title}
        </Link>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold">{submodule.title}</h1>
            {!submodule.is_active && <Badge variant="secondary">Archived</Badge>}
          </div>
          <div className="flex items-center gap-2">
            <ArchiveAdminSubmoduleButton submoduleId={submoduleId} submoduleTitle={submodule.title} isActive={submodule.is_active} />
            <DeleteAdminSubmoduleButton submoduleId={submoduleId} submoduleTitle={submodule.title} moduleId={moduleId} />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-start gap-2">
        <AdminSignDialog submoduleId={submoduleId} nextOrder={signs?.length ?? 0} />
        <AdminSignsCsvImportDialog submoduleId={submoduleId} nextOrder={signs?.length ?? 0} />
        <AdminSignsCsvExportButton signs={signs ?? []} submoduleTitle={submodule.title} />
      </div>

      <AdminSignsList submoduleId={submoduleId} signs={signs ?? []} variationsFor={variationsFor} />
    </div>
  )
}
