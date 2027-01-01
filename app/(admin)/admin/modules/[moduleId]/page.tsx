import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import CreateAdminSubmoduleForm from '@/components/admin/CreateAdminSubmoduleForm'
import AdminSubmodulesList from '@/components/admin/AdminSubmodulesList'
import DeleteAdminModuleButton from '@/components/admin/DeleteAdminModuleButton'
import ArchiveAdminModuleButton from '@/components/admin/ArchiveAdminModuleButton'
import AdminModuleContentCsvImportDialog from '@/components/admin/AdminModuleContentCsvImportDialog'
import AdminModuleContentCsvExportButton from '@/components/admin/AdminModuleContentCsvExportButton'
import { Badge } from '@/components/ui/badge'

interface Props { params: Promise<{ moduleId: string }> }

export default async function AdminModuleDetailPage({ params }: Props) {
  const { moduleId } = await params
  const supabase = await createClient()

  const { data: mod } = await supabase
    .from('admin_modules')
    .select('id, title, description, icon, is_active')
    .eq('id', moduleId)
    .single()
  if (!mod) notFound()

  const { data: submodules } = await supabase
    .from('admin_submodules')
    .select('id, title, short_title, order, is_active')
    .eq('module_id', moduleId)
    .order('order')

  const submoduleIds = submodules?.map((s) => s.id) ?? []
  const { data: signCounts } = submoduleIds.length > 0
    ? await supabase.from('admin_signs').select('submodule_id').in('submodule_id', submoduleIds)
    : { data: [] }

  function signCount(submoduleId: string) {
    return signCounts?.filter((s) => s.submodule_id === submoduleId).length ?? 0
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/modules" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-2">
          <ChevronLeft className="h-4 w-4" /> Modules Management
        </Link>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-2xl">{mod.icon}</span>
            <h1 className="text-2xl font-bold">{mod.title}</h1>
            {!mod.is_active && <Badge variant="secondary">Archived</Badge>}
          </div>
          <div className="flex items-center gap-2">
            <ArchiveAdminModuleButton moduleId={mod.id} moduleTitle={mod.title} isActive={mod.is_active} />
            <DeleteAdminModuleButton moduleId={mod.id} moduleTitle={mod.title} />
          </div>
        </div>
        {mod.description && <p className="text-sm text-muted-foreground mt-1">{mod.description}</p>}
      </div>

      <div className="space-y-3">
        <h2 className="font-semibold">Sub-modules</h2>
        <div className="flex flex-wrap items-start gap-2">
          <CreateAdminSubmoduleForm moduleId={mod.id} nextOrder={submodules?.length ?? 0} />
          <AdminModuleContentCsvImportDialog moduleId={mod.id} />
          <AdminModuleContentCsvExportButton moduleId={mod.id} moduleTitle={mod.title} />
        </div>
        <AdminSubmodulesList
          moduleId={mod.id}
          submodules={(submodules ?? []).map((sm) => ({
            id: sm.id,
            title: sm.title,
            short_title: sm.short_title,
            is_active: sm.is_active,
            signCount: signCount(sm.id),
          }))}
        />
      </div>
    </div>
  )
}
