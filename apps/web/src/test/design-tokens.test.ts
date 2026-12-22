import { describe, expect, it } from 'vitest'
import css from '../index.css?raw'

// The colors of the app live in :root of index.css. This reads them and checks the contrast of the
// pairs that are used together, so a change of a color cannot quietly make text hard to read.
// (WCAG: 4.5:1 for text, 3:1 for the edges of fields and focus rings.)
const root = /:root \{([\s\S]*?)\n\}/.exec(css)![1]

const tokens = new Map<string, string>()
for (const [, name, value] of root.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\b/g)) tokens.set(name, value)

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(tokens.get(a)!), luminance(tokens.get(b)!)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

describe('design tokens', () => {
  it('reads the colors it checks', () => {
    for (const name of ['background', 'foreground', 'card', 'primary', 'muted-foreground', 'accent', 'input', 'night']) {
      expect(tokens.has(name), name).toBe(true)
    }
  })

  // [text, background]
  it.each([
    ['foreground', 'background'],
    ['foreground', 'card'],
    ['muted-foreground', 'background'],
    ['muted-foreground', 'card'],
    ['muted-foreground', 'muted'],
    ['primary-foreground', 'primary'],
    ['primary', 'background'], // links and the active tab's icon on the page
    ['primary', 'card'],
    ['primary', 'secondary'], // the active tab
    ['accent-foreground', 'accent'], // the "match" pill
    ['foreground', 'accent'], // the plant card without a photo
    ['muted-foreground', 'accent'],
    ['primary', 'accent'], // its leaf (needs only 3:1, but it passes the stricter bar)
    ['secondary-foreground', 'secondary'],
    ['night-foreground', 'night'], // the identifying screen
  ])('text %s on %s has at least 4.5:1', (text, background) => {
    expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5)
  })

  // [edge, what it sits next to]
  it.each([
    ['input', 'background'], // a field's border on the page
    ['input', 'card'], // and against its own white fill
    ['ring', 'background'], // the focus ring
    ['ring', 'card'],
    ['scan', 'night'], // the scan line
  ])('%s against %s has at least 3:1', (edge, neighbour) => {
    expect(contrast(edge, neighbour)).toBeGreaterThanOrEqual(3)
  })
})
