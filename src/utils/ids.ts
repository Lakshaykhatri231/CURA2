export function uid(prefix: string) {
  const rand = Math.random().toString(36).slice(2, 8)
  return `${prefix}_${Date.now().toString(36)}${rand}`
}

export function patientCode(existing: string[]) {
  let n = 24000 + existing.length + 17
  while (existing.includes(`CUR-${n}`)) n++
  return `CUR-${n}`
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')
}
