import { createClient } from '@/lib/supabase/client'

type BrowserClient = ReturnType<typeof createClient>

/** Writes a fresh 0-based `order` to every row in `orderedIds`, matching their array position. */
export async function persistOrder(supabase: BrowserClient, table: 'admin_modules' | 'admin_submodules' | 'admin_signs', orderedIds: string[]) {
  const results = await Promise.all(
    orderedIds.map((id, index) => supabase.from(table).update({ order: index }).eq('id', id)),
  )
  const failed = results.find((r) => r.error)
  if (failed?.error) throw new Error(failed.error.message)
}
