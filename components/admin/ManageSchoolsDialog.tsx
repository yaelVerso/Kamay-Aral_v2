'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'
import { Building2, Plus, Pencil, Archive, ArchiveRestore } from 'lucide-react'
import { recordAuditLog } from '@/app/actions/audit'

interface School {
  id: string
  name: string
  isActive: boolean
}

export default function ManageSchoolsDialog({ schools }: { schools: School[] }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [loading, setLoading] = useState(false)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    const name = newName.trim()
    if (!name) return
    setLoading(true)
    try {
      const supabase = createClient()
      const { error } = await supabase.from('schools').insert({ name })
      if (error) throw new Error(error.code === '23505' ? 'A school with that name already exists.' : error.message)
      await recordAuditLog({ action: 'school.create', description: `added school "${name}"` })
      toast.success(`School "${name}" added`)
      setNewName('')
      router.refresh()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to add school')
    } finally {
      setLoading(false)
    }
  }

  async function handleRename(school: School) {
    const name = renameValue.trim()
    if (!name || name === school.name) { setRenamingId(null); return }
    setLoading(true)
    try {
      const supabase = createClient()
      const { error } = await supabase.from('schools').update({ name }).eq('id', school.id)
      if (error) throw new Error(error.code === '23505' ? 'A school with that name already exists.' : error.message)
      await recordAuditLog({ action: 'school.update', description: `renamed school "${school.name}" to "${name}"` })
      toast.success('School renamed')
      setRenamingId(null)
      router.refresh()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to rename school')
    } finally {
      setLoading(false)
    }
  }

  async function handleToggleActive(school: School) {
    setLoading(true)
    try {
      const supabase = createClient()
      const { error } = await supabase.from('schools').update({ is_active: !school.isActive }).eq('id', school.id)
      if (error) throw new Error(error.message)
      await recordAuditLog({
        action: school.isActive ? 'school.archive' : 'school.restore',
        description: `${school.isActive ? 'archived' : 'restored'} school "${school.name}"`,
      })
      toast.success(`School "${school.name}" ${school.isActive ? 'archived' : 'restored'}`)
      router.refresh()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update school')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="outline" className="gap-1.5" onClick={() => setOpen(true)}>
        <Building2 className="h-4 w-4" />
        Manage Schools
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Manage Schools</DialogTitle>
          <DialogDescription>Add, rename, or archive schools used to tag faculty.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleCreate} className="flex gap-2">
          <Input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New school name"
          />
          <Button type="submit" disabled={loading || !newName.trim()} className="gap-1.5 shrink-0 bg-[var(--brand-secondary)] hover:bg-[var(--brand-secondary-hover)]">
            <Plus className="h-4 w-4" />
            Add
          </Button>
        </form>

        <div className="space-y-2 max-h-80 overflow-y-auto">
          {schools.map((school) => (
            <div key={school.id} className="flex items-center justify-between gap-2 rounded-md border p-2">
              {renamingId === school.id ? (
                <Input
                  autoFocus
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onBlur={() => handleRename(school)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleRename(school) }}
                  className="h-8"
                />
              ) : (
                <span className={`text-left text-sm truncate ${school.isActive ? '' : 'text-muted-foreground line-through'}`}>
                  {school.name}
                </span>
              )}
              {renamingId !== school.id && (
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    disabled={loading}
                    onClick={() => { setRenamingId(school.id); setRenameValue(school.name) }}
                    aria-label="Edit school name"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    disabled={loading}
                    onClick={() => handleToggleActive(school)}
                    aria-label={school.isActive ? 'Archive school' : 'Restore school'}
                  >
                    {school.isActive ? <Archive className="h-3.5 w-3.5" /> : <ArchiveRestore className="h-3.5 w-3.5" />}
                  </Button>
                </div>
              )}
            </div>
          ))}
          {schools.length === 0 && (
            <p className="text-center text-sm text-muted-foreground py-6">No schools yet.</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
