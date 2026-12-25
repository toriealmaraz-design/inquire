/** Routes that use the dedicated staff dashboard chrome. */
export function isDashboardPath(pathname: string | null): boolean {
  if (!pathname) return false
  return (
    pathname === '/dashboard' ||
    pathname.startsWith('/dashboard/') ||
    pathname === '/agent/dashboard' ||
    pathname.startsWith('/agent/dashboard/')
  )
}
