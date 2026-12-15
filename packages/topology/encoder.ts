// CB-Q24: one quadrature cycle per click. Positions are effective brush
// steps, not the firmware's counter. A and B independently close to COM.
export const positions = 24 * 4
export const brush = (n: number) => ((n % positions) + positions) % positions
export const contacts = (position = 0) => [0, 1, 3, 2][position & 3]
export const phaseTicks = 4000 * 16
export const chatterUs = [80, 240, 380, 600]
