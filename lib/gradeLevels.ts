// Single source of truth for which grade levels are selectable. Extending the
// range (e.g. adding grade 4) is just adding a number here — students.grade_level
// has no database check constraint, so this needs no migration.
export const GRADE_LEVELS = [1, 2, 3] as const
export type GradeLevel = (typeof GRADE_LEVELS)[number]

export function isValidGradeLevel(value: number): value is GradeLevel {
  return (GRADE_LEVELS as readonly number[]).includes(value)
}

export function gradeLevelLabel(value: number | null): string {
  return value === null ? 'All grades' : `Grade ${value}`
}
