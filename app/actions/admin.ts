'use server'

import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { sendTeacherInviteEmail, sendStudentInviteEmail } from '@/lib/email/templates'
import { recordAuditLog } from '@/app/actions/audit'
import { isValidStudentId, isValidTeacherId, STUDENT_ID_HINT, TEACHER_ID_HINT } from '@/lib/idNumberPolicy'
import { readAuthEmailError } from '@/lib/authErrors'
import { findConflictingTeacherGrade } from '@/lib/queries/teacherAssignments'

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL!

async function requireAdmin() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || user.user_metadata?.role !== 'admin') {
    throw new Error('Not authorized')
  }
  return { supabase, user }
}


// Returns { error } instead of throwing — a thrown Server Action error gets
// redacted by Next.js in production (surfaces client-side as an opaque
// "Minified React error #441" instead of this function's actual message),
// same reasoning as resolveLoginEmail in app/actions/auth.ts.
export async function createTeacherAction(payload: {
  firstName: string
  lastName: string
  email: string
  idNumber: string
  schoolId?: string | null
}): Promise<{ error: string } | { error?: undefined }> {
  await requireAdmin()

  const firstName = payload.firstName.trim()
  const lastName = payload.lastName.trim()
  const fullName = `${firstName} ${lastName}`.trim()
  const idNumber = payload.idNumber.trim()
  const email = payload.email.trim().toLowerCase()
  const schoolId = payload.schoolId || null

  if (!isValidTeacherId(idNumber)) return { error: TEACHER_ID_HINT }

  const admin = createAdminClient()

  const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
    type: 'invite',
    email,
    options: { redirectTo: `${SITE_URL}/setup-password?role=teacher` },
  })
  if (linkError) return { error: readAuthEmailError(linkError) }

  const userId = linkData.user.id

  const { error: teacherError } = await admin
    .from('teachers')
    .insert({ id: userId, full_name: fullName, first_name: firstName, last_name: lastName, id_number: idNumber, school_id: schoolId })
  if (teacherError) {
    await admin.auth.admin.deleteUser(userId)
    if (teacherError.code === '23505') return { error: 'That ID number is already in use.' }
    return { error: teacherError.message }
  }

  await admin.auth.admin.updateUserById(userId, { user_metadata: { role: 'teacher', full_name: fullName } })

  try {
    await sendTeacherInviteEmail(email, fullName, linkData.properties.action_link)
  } catch {
    return { error: 'Account created but invite email failed to send. Use Resend Invite to try again.' }
  }

  await recordAuditLog({ action: 'teacher.create', description: `created teacher account for ${fullName}` })
  return {}
}

// Returns { error } instead of throwing — see createTeacherAction above.
export async function createStudentAction(payload: {
  firstName: string
  lastName: string
  email: string
  idNumber: string
  sectionId?: string | null
  teacherId?: string | null
  gradeLevel?: number | null
}): Promise<{ error: string } | { error?: undefined }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const isAdmin = user.user_metadata?.role === 'admin'
  const isTeacher = user.user_metadata?.role === 'teacher'
  // A non-admin can never hand a student to someone else — only to themselves.
  if (payload.teacherId && !isAdmin && payload.teacherId !== user.id) return { error: 'Not authorized' }

  let teacherId = payload.teacherId ?? null

  if (payload.sectionId) {
    const { data: section } = await supabase
      .from('sections')
      .select('id')
      .eq('id', payload.sectionId)
      .eq('teacher_id', user.id)
      .single()
    if (!section && !isAdmin) return { error: 'Section not found or access denied' }
  } else if (!isAdmin) {
    // No section — a teacher creating a student here is always creating one
    // for themself directly (the "My Students" flow), never for another teacher.
    if (!isTeacher) return { error: 'Not authorized' }
    teacherId = user.id
  }

  if (teacherId && payload.gradeLevel) {
    const conflict = await findConflictingTeacherGrade(supabase, teacherId, payload.gradeLevel)
    if (conflict !== null) return { error: `This teacher already has Grade ${conflict} students assigned — one teacher handles one grade at a time.` }
  }

  const firstName = payload.firstName.trim()
  const lastName = payload.lastName.trim()
  const fullName = `${firstName} ${lastName}`.trim()
  const email = payload.email.trim().toLowerCase()
  const idNumber = payload.idNumber.trim()

  if (!isValidStudentId(idNumber)) return { error: STUDENT_ID_HINT }

  const admin = createAdminClient()

  const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
    type: 'invite',
    email,
    options: { redirectTo: `${SITE_URL}/setup-password?role=student` },
  })
  if (linkError) return { error: readAuthEmailError(linkError) }

  const userId = linkData.user.id

  const { error: studentError } = await admin.from('students').insert({
    id: userId,
    section_id: payload.sectionId ?? null,
    teacher_id: teacherId,
    grade_level: payload.gradeLevel ?? null,
    full_name: fullName,
    first_name: firstName,
    last_name: lastName,
    email,
    id_number: idNumber,
  })
  if (studentError) {
    await admin.auth.admin.deleteUser(userId)
    if (studentError.code === '23505') return { error: 'That ID number is already in use.' }
    return { error: studentError.message }
  }

  try {
    await sendStudentInviteEmail(email, fullName, linkData.properties.action_link)
  } catch {
    return { error: 'Account created but invite email failed to send. Use Resend Invite to try again.' }
  }

  let description = `created student account for ${fullName}`
  let taggedSection: { id: string; name: string } | null = null
  if (payload.sectionId) {
    const { data: section } = await admin.from('sections').select('id, name').eq('id', payload.sectionId).single()
    if (section) {
      description += ` in section ${section.name}`
      taggedSection = section
    }
  }
  await recordAuditLog({
    action: 'student.create',
    description,
    sectionId: taggedSection?.id,
    sectionName: taggedSection?.name,
  })
  return {}
}

// accounts are deactivated (banned), never deleted — deletion is manual, in Supabase directly

export async function deactivateTeacherAction(teacherId: string) {
  await requireAdmin()
  const admin = createAdminClient()

  const { data: teacher } = await admin.from('teachers').select('full_name').eq('id', teacherId).single()

  const { error: banError } = await admin.auth.admin.updateUserById(teacherId, { ban_duration: '87600h' })
  if (banError) throw new Error(banError.message)
  const { error } = await admin.from('teachers').update({ is_active: false }).eq('id', teacherId)
  if (error) throw new Error(error.message)

  await recordAuditLog({ action: 'teacher.deactivate', description: `deactivated teacher account for ${teacher?.full_name ?? 'a teacher'}` })
}

export async function reactivateTeacherAction(teacherId: string) {
  await requireAdmin()
  const admin = createAdminClient()

  const { data: teacher } = await admin.from('teachers').select('full_name').eq('id', teacherId).single()

  const { error: banError } = await admin.auth.admin.updateUserById(teacherId, { ban_duration: 'none' })
  if (banError) throw new Error(banError.message)
  const { error } = await admin.from('teachers').update({ is_active: true }).eq('id', teacherId)
  if (error) throw new Error(error.message)

  await recordAuditLog({ action: 'teacher.reactivate', description: `reactivated teacher account for ${teacher?.full_name ?? 'a teacher'}` })
}

// Returns { error } instead of throwing — same reasoning as createTeacherAction.
export async function approveTeacherAction(payload: {
  teacherId: string
  idNumber: string
  schoolId?: string | null
}): Promise<{ error: string } | { error?: undefined }> {
  await requireAdmin()
  const admin = createAdminClient()

  const idNumber = payload.idNumber.trim()
  if (!isValidTeacherId(idNumber)) return { error: TEACHER_ID_HINT }

  const { data: teacher } = await admin.from('teachers').select('full_name').eq('id', payload.teacherId).single()

  const { error } = await admin
    .from('teachers')
    .update({ is_approved: true, id_number: idNumber, school_id: payload.schoolId || null })
    .eq('id', payload.teacherId)
  if (error) {
    if (error.code === '23505') return { error: 'That ID number is already in use.' }
    return { error: error.message }
  }

  await recordAuditLog({ action: 'teacher.approve', description: `approved teacher registration for ${teacher?.full_name ?? 'a teacher'}` })
  return {}
}

// Self-registered accounts are never activated, so unlike deactivation there's
// nothing to preserve — delete the auth.users row outright, which cascades to
// the teachers row (teachers.id references auth.users(id) on delete cascade).
export async function rejectTeacherAction(teacherId: string) {
  await requireAdmin()
  const admin = createAdminClient()

  const { data: teacher } = await admin.from('teachers').select('full_name').eq('id', teacherId).single()

  const { error } = await admin.auth.admin.deleteUser(teacherId)
  if (error) throw new Error(error.message)

  await recordAuditLog({ action: 'teacher.reject', description: `rejected teacher registration for ${teacher?.full_name ?? 'a teacher'}` })
}

export async function deactivateStudentAction(studentId: string) {
  await requireAdmin()
  const admin = createAdminClient()

  const { data: student } = await admin.from('students').select('full_name').eq('id', studentId).single()

  const { error: banError } = await admin.auth.admin.updateUserById(studentId, { ban_duration: '87600h' })
  if (banError) throw new Error(banError.message)
  const { error } = await admin.from('students').update({ is_active: false }).eq('id', studentId)
  if (error) throw new Error(error.message)

  await recordAuditLog({ action: 'student.deactivate', description: `deactivated student account for ${student?.full_name ?? 'a student'}` })
}

export async function reactivateStudentAction(studentId: string) {
  await requireAdmin()
  const admin = createAdminClient()

  const { data: student } = await admin.from('students').select('full_name').eq('id', studentId).single()

  const { error: banError } = await admin.auth.admin.updateUserById(studentId, { ban_duration: 'none' })
  if (banError) throw new Error(banError.message)
  const { error } = await admin.from('students').update({ is_active: true }).eq('id', studentId)
  if (error) throw new Error(error.message)

  await recordAuditLog({ action: 'student.reactivate', description: `reactivated student account for ${student?.full_name ?? 'a student'}` })
}

// Returns { error } instead of throwing — same reasoning as createTeacherAction:
// Next.js redacts thrown Server Action errors in production, which surfaced
// as an opaque "Minified React error #441" instead of e.g. "no changes" or
// "ID number already in use" when editing with unchanged/duplicate values.
export async function updateTeacherAction(payload: {
  teacherId: string
  firstName: string
  lastName: string
  idNumber: string
  email: string
  schoolId?: string | null
}): Promise<{ error: string } | { error?: undefined }> {
  await requireAdmin()
  const admin = createAdminClient()

  const firstName = payload.firstName.trim()
  const lastName = payload.lastName.trim()
  const fullName = `${firstName} ${lastName}`.trim()
  const idNumber = payload.idNumber.trim()
  const email = payload.email.trim().toLowerCase()
  const schoolId = payload.schoolId || null

  if (!isValidTeacherId(idNumber)) return { error: TEACHER_ID_HINT }

  const { error: authError } = await admin.auth.admin.updateUserById(payload.teacherId, {
    email,
    user_metadata: { role: 'teacher', full_name: fullName },
  })
  if (authError) return { error: readAuthEmailError(authError) }

  const { error } = await admin
    .from('teachers')
    .update({ full_name: fullName, first_name: firstName, last_name: lastName, id_number: idNumber, school_id: schoolId })
    .eq('id', payload.teacherId)
  if (error) {
    if (error.code === '23505') return { error: 'That ID number is already in use.' }
    return { error: error.message }
  }

  await recordAuditLog({ action: 'teacher.update', description: `updated teacher account for ${fullName}` })
  return {}
}

export async function updateStudentAction(payload: {
  studentId: string
  firstName: string
  lastName: string
  idNumber: string
  email: string
  sectionId: string | null
  teacherId?: string | null
  gradeLevel?: number | null
}): Promise<{ error: string } | { error?: undefined }> {
  await requireAdmin()
  const admin = createAdminClient()

  const firstName = payload.firstName.trim()
  const lastName = payload.lastName.trim()
  const fullName = `${firstName} ${lastName}`.trim()
  const idNumber = payload.idNumber.trim()
  const email = payload.email.trim().toLowerCase()

  if (!isValidStudentId(idNumber)) return { error: STUDENT_ID_HINT }

  if (payload.teacherId && payload.gradeLevel) {
    const conflict = await findConflictingTeacherGrade(admin, payload.teacherId, payload.gradeLevel, payload.studentId)
    if (conflict !== null) return { error: `This teacher already has Grade ${conflict} students assigned — one teacher handles one grade at a time.` }
  }

  const { error: authError } = await admin.auth.admin.updateUserById(payload.studentId, {
    email,
    user_metadata: { full_name: fullName },
  })
  if (authError) return { error: readAuthEmailError(authError) }

  const { error } = await admin
    .from('students')
    .update({
      full_name: fullName,
      first_name: firstName,
      last_name: lastName,
      id_number: idNumber,
      email,
      section_id: payload.sectionId,
      teacher_id: payload.teacherId ?? null,
      grade_level: payload.gradeLevel ?? null,
    })
    .eq('id', payload.studentId)
  if (error) {
    if (error.code === '23505') return { error: 'That ID number is already in use.' }
    return { error: error.message }
  }

  await recordAuditLog({ action: 'student.update', description: `updated student account for ${fullName}` })
  return {}
}

export async function resendTeacherInviteAction(teacherId: string) {
  await requireAdmin()
  const admin = createAdminClient()

  const { data: teacher } = await admin.from('teachers').select('full_name').eq('id', teacherId).single()
  const { data: authUser, error: userError } = await admin.auth.admin.getUserById(teacherId)
  if (userError || !authUser.user.email) throw new Error('Could not find that teacher\'s email address')

  const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
    type: 'recovery',
    email: authUser.user.email,
    options: { redirectTo: `${SITE_URL}/setup-password?role=teacher` },
  })
  if (linkError) throw new Error(linkError.message)

  await sendTeacherInviteEmail(authUser.user.email, teacher?.full_name ?? 'there', linkData.properties.action_link)

  await recordAuditLog({ action: 'teacher.resend_invite', description: `resent invite for ${teacher?.full_name ?? 'a teacher'}` })
}

export async function resendStudentInviteAction(studentId: string) {
  await requireAdmin()
  const admin = createAdminClient()

  const { data: student } = await admin.from('students').select('full_name, email').eq('id', studentId).single()
  if (!student?.email) throw new Error('That student has no email on file')

  const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
    type: 'recovery',
    email: student.email,
    options: { redirectTo: `${SITE_URL}/setup-password?role=student` },
  })
  if (linkError) throw new Error(linkError.message)

  await sendStudentInviteEmail(student.email, student.full_name, linkData.properties.action_link)

  await recordAuditLog({ action: 'student.resend_invite', description: `resent invite for ${student.full_name}` })
}

export async function createSectionForTeacherAction(payload: { teacherId: string; name: string }) {
  await requireAdmin()
  const admin = createAdminClient()
  const name = payload.name.trim()

  const { data: newSection, error } = await admin
    .from('sections')
    .insert({ teacher_id: payload.teacherId, name })
    .select('id')
    .single()
  if (error) throw new Error(error.message)

  const { data: teacher } = await admin.from('teachers').select('full_name').eq('id', payload.teacherId).single()
  await recordAuditLog({
    action: 'section.create',
    description: `created section ${name} for ${teacher?.full_name ?? 'a teacher'}`,
    sectionId: newSection?.id,
    sectionName: name,
  })
}

export async function renameSectionAction(sectionId: string, name: string) {
  const trimmed = name.trim()
  if (!trimmed) throw new Error('Section name cannot be empty')

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const isAdmin = user.user_metadata?.role === 'admin'
  const client = isAdmin ? createAdminClient() : supabase

  const { data: section } = await client
    .from('sections')
    .select('id, name, teacher_id')
    .eq('id', sectionId)
    .single()
  if (!section) throw new Error('Section not found')
  if (!isAdmin && section.teacher_id !== user.id) throw new Error('Not authorized')

  const { error } = await client.from('sections').update({ name: trimmed }).eq('id', sectionId)
  if (error) throw new Error(error.message)

  await recordAuditLog({
    action: 'section.rename',
    description: `renamed section ${section.name} to ${trimmed}`,
    sectionId: section.id,
    sectionName: trimmed,
  })
}

export async function deleteSectionAction(sectionId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const isAdmin = user.user_metadata?.role === 'admin'
  const client = isAdmin ? createAdminClient() : supabase

  const { data: section } = await client
    .from('sections')
    .select('id, name, teacher_id')
    .eq('id', sectionId)
    .single()
  if (!section) throw new Error('Section not found')
  if (!isAdmin && section.teacher_id !== user.id) throw new Error('Not authorized')

  const { error } = await client.from('sections').delete().eq('id', sectionId)
  if (error) throw new Error(error.message)

  await recordAuditLog({
    action: 'section.delete',
    description: `deleted section ${section.name}`,
    sectionId: section.id,
    sectionName: section.name,
  })
}

export async function removeStudentFromSectionAction(studentId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const isAdmin = user.user_metadata?.role === 'admin'

  if (!isAdmin) {
    const { data: student } = await supabase
      .from('students')
      .select('section_id')
      .eq('id', studentId)
      .single()
    if (!student?.section_id) throw new Error('Student is not assigned to a section')

    const { data: section } = await supabase
      .from('sections')
      .select('id')
      .eq('id', student.section_id)
      .eq('teacher_id', user.id)
      .single()
    if (!section) throw new Error('Not authorized')
  }

  const client = isAdmin ? createAdminClient() : supabase

  const { data: before } = await client.from('students').select('full_name, section_id').eq('id', studentId).single()
  const { data: oldSection } = before?.section_id
    ? await client.from('sections').select('name').eq('id', before.section_id).single()
    : { data: null }

  const { error } = await client.from('students').update({ section_id: null }).eq('id', studentId)
  if (error) throw new Error(error.message)

  await recordAuditLog({
    action: 'student.remove_from_section',
    description: `removed ${before?.full_name ?? 'a student'} from section ${oldSection?.name ?? 'unknown'}`,
    sectionId: before?.section_id,
    sectionName: oldSection?.name,
  })
}

export async function addExistingStudentToSectionAction(payload: { studentId: string; sectionId: string }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const isAdmin = user.user_metadata?.role === 'admin'

  if (!isAdmin) {
    const { data: section } = await supabase
      .from('sections')
      .select('id')
      .eq('id', payload.sectionId)
      .eq('teacher_id', user.id)
      .single()
    if (!section) throw new Error('Section not found or access denied')
  }

  const client = isAdmin ? createAdminClient() : supabase

  const { data: target } = await client
    .from('students')
    .select('full_name, section_id, is_active')
    .eq('id', payload.studentId)
    .single()
  if (target?.section_id) throw new Error('Student is already assigned to a section')
  if (target && !target.is_active) throw new Error('Cannot add a deactivated student to a section')

  const { error } = await client
    .from('students')
    .update({ section_id: payload.sectionId })
    .eq('id', payload.studentId)
  if (error) throw new Error(error.message)

  const { data: section } = await client.from('sections').select('name').eq('id', payload.sectionId).single()
  await recordAuditLog({
    action: 'student.add_to_section',
    description: `added ${target?.full_name ?? 'a student'} to section ${section?.name ?? 'unknown'}`,
    sectionId: payload.sectionId,
    sectionName: section?.name,
  })
}

// Flat, section-less equivalent of addExistingStudentToSectionAction — always
// assigns to the calling teacher themself, never to another teacher.
export async function addExistingStudentToTeacherAction(studentId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')
  if (user.user_metadata?.role !== 'teacher') throw new Error('Not authorized')

  const { data: target } = await supabase
    .from('students')
    .select('full_name, section_id, teacher_id, grade_level, is_active')
    .eq('id', studentId)
    .single()
  if (target?.section_id || target?.teacher_id) throw new Error('Student is already assigned')
  if (target && !target.is_active) throw new Error('Cannot add a deactivated student')

  if (target?.grade_level) {
    const conflict = await findConflictingTeacherGrade(supabase, user.id, target.grade_level, studentId)
    if (conflict !== null) throw new Error(`You already have Grade ${conflict} students assigned — one teacher handles one grade at a time.`)
  }

  const { error } = await supabase.from('students').update({ teacher_id: user.id }).eq('id', studentId)
  if (error) throw new Error(error.message)

  await recordAuditLog({
    action: 'student.add_direct',
    description: `added ${target?.full_name ?? 'a student'} directly to my students`,
  })
}

// Clears a direct teacher assignment. Guarded against section-based
// students, whose teacher_id mirrors their section's teacher (see the
// backfill migration) — unassigning those here would silently break sign
// override resolution for a student who is still actually in a section.
export async function removeStudentFromTeacherAction(studentId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const isAdmin = user.user_metadata?.role === 'admin'
  const client = isAdmin ? createAdminClient() : supabase

  const { data: target } = await client
    .from('students')
    .select('full_name, section_id, teacher_id')
    .eq('id', studentId)
    .single()
  if (!target || target.section_id) throw new Error('Student is assigned via a section — remove them from the section instead')
  if (!isAdmin && target.teacher_id !== user.id) throw new Error('Not authorized')

  const { error } = await client.from('students').update({ teacher_id: null }).eq('id', studentId)
  if (error) throw new Error(error.message)

  await recordAuditLog({
    action: 'student.remove_direct',
    description: `removed ${target.full_name} from my students`,
  })
}

// Lets a teacher set the grade level on their own directly-assigned
// students — previously only admins could do this (via EditStudentDialog).
export async function setOwnStudentGradeLevelAction(payload: { studentId: string; gradeLevel: number | null }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')
  if (user.user_metadata?.role !== 'teacher') throw new Error('Not authorized')

  const { data: target } = await supabase
    .from('students')
    .select('full_name, section_id, teacher_id')
    .eq('id', payload.studentId)
    .single()
  if (!target || target.section_id || target.teacher_id !== user.id) throw new Error('Not authorized')

  if (payload.gradeLevel) {
    const conflict = await findConflictingTeacherGrade(supabase, user.id, payload.gradeLevel, payload.studentId)
    if (conflict !== null) throw new Error(`You already have Grade ${conflict} students assigned — one teacher handles one grade at a time.`)
  }

  const { error } = await supabase.from('students').update({ grade_level: payload.gradeLevel }).eq('id', payload.studentId)
  if (error) throw new Error(error.message)

  await recordAuditLog({
    action: 'student.set_grade_level',
    description: `set grade level for ${target.full_name}`,
  })
}
