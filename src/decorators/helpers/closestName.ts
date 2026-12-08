/**
 * The candidate nearest `name` by edit distance (insertions, deletions and
 * substitutions, ignoring case), when one is near enough to be a likely slip:
 * within a third of `name`'s length, or one edit for a name shorter than
 * six characters. The first candidate wins a tie; `null` when none is near.
 */
export default function closestName(name: string, candidates: readonly string[]): string | null {
  const maxDistance = Math.max(1, Math.floor(name.length / 3))
  const lowercasedName = name.toLowerCase()

  let closest: string | null = null
  let closestDistance = maxDistance + 1

  for (const candidate of candidates) {
    const distance = editDistance(lowercasedName, candidate.toLowerCase())
    if (distance < closestDistance) {
      closest = candidate
      closestDistance = distance
    }
  }

  return closest
}

function editDistance(a: string, b: string) {
  let previousRow = Array.from({ length: b.length + 1 }, (_, index) => index)

  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      const substitutionCost = a[i - 1] === b[j - 1] ? 0 : 1
      row[j] = Math.min(previousRow[j]! + 1, row[j - 1]! + 1, previousRow[j - 1]! + substitutionCost)
    }
    previousRow = row
  }

  return previousRow[b.length]!
}
