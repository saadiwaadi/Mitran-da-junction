export function hoursUntil(iso?: string): string {
  if (!iso) return ''
  const ms = new Date(iso).getTime() - Date.now()
  if (ms <= 0) return 'past deadline'
  const hrs = Math.round(ms / (1000 * 60 * 60))
  if (hrs < 1) return 'less than 1h left'
  return `${hrs}h left`
}
