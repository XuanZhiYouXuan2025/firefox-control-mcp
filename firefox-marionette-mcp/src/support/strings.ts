export function str(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.length === 0) throw new Error(name + ' must be a non-empty string')
  return value
}

export function format(value: unknown): string {
  if (typeof value === 'string') return value
  if (value === undefined) return 'null'
  try { return JSON.stringify(value, null, 2) } catch { return String(value) }
}
