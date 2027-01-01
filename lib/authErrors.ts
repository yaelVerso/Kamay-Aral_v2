// Supabase's admin auth API sometimes returns a duplicate-email failure with
// a response body that has none of msg/message/error_description/error, so
// supabase-js falls back to JSON.stringify()'ing it — authError.message ends
// up being the literal string "{}" instead of anything readable. The error
// code isn't reliably populated for this case either, so treat any blank or
// "{}" message as "email already in use" rather than surfacing it raw.
export function readAuthEmailError(authError: { message: string; code?: string }): string {
  if (authError.code === 'email_exists') return 'That email is already in use.'
  if (!authError.message || authError.message === '{}') return 'That email is already in use.'
  return authError.message
}
