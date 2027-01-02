import type { Module } from '@/content/types'
import type { createClient } from '@/lib/supabase/server'
import { getAllAdminModules, getAllAdminModulesWithContent, matchesGrade } from '@/lib/queries/adminContent'
import { getCustomModulesForSection, getCustomModulesForTeacherDirect, getCustomModuleTree } from '@/lib/queries/customContent'

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>

export interface PickableModule {
  id: string
  title: string
  icon: string
}

function toPickable(mods: { id: string; title: string; icon: string }[]): PickableModule[] {
  return mods.map((m) => ({ id: m.id, title: m.title, icon: m.icon }))
}

/** Derives the picker list from an already-fetched full Module[] (e.g. getReportableModulesForSection's result), avoiding a second round of queries. */
export function toPickableFromModules(modules: Module[]): PickableModule[] {
  return toPickable(modules.filter((m) => m.subModules.length > 0))
}

/**
 * This section's assigned custom modules + all (global) admin modules —
 * id/title/icon only, for the report module-picker checklist. sectionId
 * null (unassigned student) simply omits custom modules.
 */
export async function getPickableModulesForSection(supabase: SupabaseServerClient, sectionId: string | null): Promise<PickableModule[]> {
  const [admin, custom] = await Promise.all([
    getAllAdminModules(supabase),
    sectionId ? getCustomModulesForSection(supabase, sectionId) : Promise.resolve([]),
  ])
  return [...toPickable(custom), ...toPickable(admin)]
}

/**
 * Same two sources as getPickableModulesForSection, but with full
 * sub-module/sign data — what buildTopicReportData actually needs to
 * compute per-topic percentages and weak-sign breakdowns.
 */
export async function getReportableModulesForSection(supabase: SupabaseServerClient, sectionId: string | null): Promise<Module[]> {
  const admin = await getAllAdminModulesWithContent(supabase)

  let custom: Module[] = []
  if (sectionId) {
    const summaries = await getCustomModulesForSection(supabase, sectionId)
    const trees = await Promise.all(summaries.map((s) => getCustomModuleTree(supabase, s.id)))
    custom = trees.filter((m): m is Module => m !== null)
  }

  return [...custom, ...admin]
}

/**
 * Flat, section-less equivalents of the two functions above, for a
 * teacher's directly-assigned students ("My Students"). studentGradeLevel,
 * when passed, excludes admin modules tagged for a different grade than
 * that one student — omit it to get every grade (e.g. for a class-wide
 * picker spanning students of different grades); custom modules have no
 * grade concept and are never filtered by it.
 */
export async function getPickableModulesForTeacherDirect(supabase: SupabaseServerClient, teacherId: string, studentGradeLevel?: number | null): Promise<PickableModule[]> {
  const [allAdmin, custom] = await Promise.all([
    getAllAdminModules(supabase),
    getCustomModulesForTeacherDirect(supabase, teacherId),
  ])
  const admin = studentGradeLevel === undefined ? allAdmin : allAdmin.filter((m) => matchesGrade(m.grade_level, studentGradeLevel))
  return [...toPickable(custom), ...toPickable(admin)]
}

export async function getReportableModulesForTeacherDirect(supabase: SupabaseServerClient, teacherId: string, studentGradeLevel?: number | null): Promise<Module[]> {
  const [admin, summaries] = await Promise.all([
    getAllAdminModulesWithContent(supabase, undefined, studentGradeLevel),
    getCustomModulesForTeacherDirect(supabase, teacherId),
  ])
  const trees = await Promise.all(summaries.map((s) => getCustomModuleTree(supabase, s.id)))
  const custom = trees.filter((m): m is Module => m !== null)
  return [...custom, ...admin]
}
