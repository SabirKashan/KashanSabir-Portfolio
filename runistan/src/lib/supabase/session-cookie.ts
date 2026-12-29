/** Supabase keeps the session in cookies with this kind of name. Visitors without an account have none. */
export const isSessionCookie = (name: string) => /^sb-.+-auth-token/.test(name);
