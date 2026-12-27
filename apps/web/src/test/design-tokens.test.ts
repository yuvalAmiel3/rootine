import { describe, expect, it } from 'vitest'
import css from '../index.css?raw'
import html from '../../index.html?raw'
import manifest from '../../public/manifest.webmanifest?raw'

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
    for (const name of ['background', 'foreground', 'card', 'primary', 'muted-foreground', 'accent', 'input', 'night', 'ok', 'ok-ink', 'ok-soft', 'warn', 'warn-ink', 'warn-soft']) {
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
    ['foreground', 'secondary'],
    // Plant health: words use the -ink shades. The plain ok and warn colors are not text colors.
    ['ok-ink', 'ok-soft'],
    ['ok-ink', 'background'],
    ['ok-ink', 'card'],
    ['warn-ink', 'warn-soft'],
    ['warn-ink', 'background'],
    ['warn-ink', 'card'],
  ])('text %s on %s has at least 4.5:1', (text, background) => {
    expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5)
  })

  // [edge, what it sits next to]
  it.each([
    ['input', 'background'], // a field's border on the page
    ['input', 'card'], // and against its own white fill
    ['ring', 'background'], // the focus ring
    ['ring', 'card'],
    ['ok', 'ok-soft'], // a health dot or icon on its tint
    ['warn', 'warn-soft'],
  ])('%s against %s has at least 3:1', (edge, neighbour) => {
    expect(contrast(edge, neighbour)).toBeGreaterThanOrEqual(3)
  })

  // The first paint, the browser bar and the phone's launch screen must be the colour of the loading
  // screen (--background). HTML and the manifest cannot read CSS variables, so they repeat it.
  describe('the colour written out in index.html and the manifest', () => {
    const background = tokens.get('background')!

    it('is the page background in the loader, the theme colour and the launch screen', () => {
      expect(/<meta name="theme-color" content="(#[0-9a-f]{6})"/i.exec(html)?.[1]).toBe(background)
      expect(/id="root"><div style="[^"]*background: (#[0-9a-f]{6})/i.exec(html)?.[1]).toBe(background)
      const { background_color, theme_color } = JSON.parse(manifest) as { background_color: string; theme_color: string }
      expect([background_color, theme_color]).toEqual([background, background])
    })
  })
})

describe('the Identifying screen scan band', () => {
  const band = /\.vf-band \.splash-scan \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? ''

  it('is built from the tokens only: no hex, rgb or named colors', () => {
    expect(band).toContain('var(--ok)')
    expect(band).toContain('var(--vf-scan)')
    expect(band).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\b(?:white|black)\b/)
  })
})
