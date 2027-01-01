'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Switch } from '@/components/ui/switch'
import { toast } from 'sonner'
import { recordAuditLog } from '@/app/actions/audit'

interface Section {
  id: string
  name: string
}

interface Props {
  moduleId: string
  sections: Section[]
  assignedSectionIds: string[]
  assignedToOwnStudents: boolean
}

export default function AssignModuleSections({ moduleId, sections, assignedSectionIds, assignedToOwnStudents }: Props) {
  const [assigned, setAssigned] = useState(new Set(assignedSectionIds))
  const [ownStudents, setOwnStudents] = useState(assignedToOwnStudents)
  const [pending, setPending] = useState<string | null>(null)
  const [ownPending, setOwnPending] = useState(false)
  const router = useRouter()

  async function toggleOwnStudents(checked: boolean) {
    setOwnPending(true)
    const supabase = createClient()
    try {
      const { error } = await supabase.from('custom_modules').update({ assigned_to_own_students: checked }).eq('id', moduleId)
      if (error) throw new Error(error.message)
      await recordAuditLog({
        action: checked ? 'custom_module.assign_own_students' : 'custom_module.unassign_own_students',
        description: `${checked ? 'assigned' : 'unassigned'} a custom module ${checked ? 'to' : 'from'} my own students`,
      })
      setOwnStudents(checked)
      router.refresh()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update assignment')
    } finally {
      setOwnPending(false)
    }
  }

  async function toggle(section: Section, checked: boolean) {
    setPending(section.id)
    const supabase = createClient()
    try {
      if (checked) {
        const { error } = await supabase.from('custom_module_sections').insert({ module_id: moduleId, section_id: section.id })
        if (error) throw new Error(error.message)
        await recordAuditLog({
          action: 'custom_module.assign_section',
          description: `assigned a custom module to ${section.name}`,
          sectionId: section.id,
          sectionName: section.name,
        })
      } else {
        const { error } = await supabase.from('custom_module_sections').delete().eq('module_id', moduleId).eq('section_id', section.id)
        if (error) throw new Error(error.message)
        await recordAuditLog({
          action: 'custom_module.unassign_section',
          description: `unassigned a custom module from ${section.name}`,
          sectionId: section.id,
          sectionName: section.name,
        })
      }
      setAssigned((prev) => {
        const next = new Set(prev)
        if (checked) next.add(section.id)
        else next.delete(section.id)
        return next
      })
      router.refresh()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update assignment')
    } finally {
      setPending(null)
    }
  }

  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm space-y-3">
      <div>
        <h2 className="font-semibold">Assign to Sections</h2>
        <p className="text-sm text-muted-foreground">Turn on who should see this module.</p>
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between rounded-lg border px-3 py-2">
          <span className="text-sm font-medium">My students (directly assigned)</span>
          <Switch
            checked={ownStudents}
            onCheckedChange={toggleOwnStudents}
            disabled={ownPending}
          />
        </div>
        {sections.map((section) => (
          <div key={section.id} className="flex items-center justify-between rounded-lg border px-3 py-2">
            <span className="text-sm font-medium">{section.name}</span>
            <Switch
              checked={assigned.has(section.id)}
              onCheckedChange={(checked) => toggle(section, checked)}
              disabled={pending === section.id}
            />
          </div>
        ))}
      </div>
    </div>
  )
}
