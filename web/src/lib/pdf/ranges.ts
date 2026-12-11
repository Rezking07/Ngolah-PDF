/** "1-3, 5, 8-10" -> [[1,2,3],[5],[8,9,10]] (1-based). null bila tidak valid. */
export function parseRanges(text: string, max: number): number[][] | null {
  const parts = text.split(/[,;]+/).map((s) => s.trim()).filter(Boolean)
  if (!parts.length) return null
  const groups: number[][] = []
  for (const part of parts) {
    const m = part.match(/^(\d+)\s*(?:[-–]\s*(\d+|akhir|end))?$/i)
    if (!m) return null
    const a = Number(m[1])
    const b = m[2] === undefined ? a : /^\d+$/.test(m[2]) ? Number(m[2]) : max
    if (a < 1 || b < 1 || a > max || b > max || a > b) return null
    groups.push(Array.from({ length: b - a + 1 }, (_, k) => a + k))
  }
  return groups
}
