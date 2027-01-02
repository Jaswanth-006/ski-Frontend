interface CostLine {
  cost: string
}

const isTyped = (line: CostLine) => line.cost.trim() !== ''

/** The bill is split over every item or over none: half a split would guess the rest. */
export const itemCostProblem = (lines: CostLine[]): string | null =>
  lines.some(isTyped) && !lines.every(isTyped) ? 'Type the bill amount of every item, or of none.' : null

/** What the items add up to, or null while no amount is typed. */
export const itemCostTotal = (lines: CostLine[]): number | null =>
  lines.some(isTyped) ? lines.reduce((sum, line) => sum + (Number(line.cost) || 0), 0) : null
