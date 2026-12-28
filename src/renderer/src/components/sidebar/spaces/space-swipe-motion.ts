const SPRING_RESPONSE = 0.3
const FRAME_MS = 1000 / 60
const MAX_SETTLE_MS = 420
const RUBBER_BAND = 36

/** How far the list gives when no Space lies that way: easy at first, then firm. */
export const rubberBand = (travel: number): number =>
  Math.sign(travel) * RUBBER_BAND * (1 - Math.exp(-Math.abs(travel) / 140))

/** Offsets per frame from `from` to `to`, leaving at the fingers' speed (px per ms). */
export function settleOffsets(from: number, to: number, speed: number): number[] {
  const omega = (2 * Math.PI) / (SPRING_RESPONSE * 1000)
  const start = from - to
  const side = Math.sign(start)
  const offsets = [from]
  for (let at = FRAME_MS; at < MAX_SETTLE_MS; at += FRAME_MS) {
    const left = (start + (speed + omega * start) * at) * Math.exp(-omega * at)
    // A hard flick would carry past the edge and show a gap beside the list.
    if (left * side < 0.5) {
      break
    }
    offsets.push(to + left)
  }
  return [...offsets, to]
}

type Layer = { element: HTMLElement; base: number }

/** Whole device pixels, or the edge between the two layers would blend with what is behind them. */
const at = (x: number): string => {
  const ratio = window.devicePixelRatio
  return `translate3d(${Math.round(x * ratio) / ratio}px, 0, 0)`
}

/** Each layer gets its own transform: a variable on their parent would restyle every row. */
export class SpaceStrip {
  private layers: Layer[] = []
  private animations: Animation[] = []
  private frame = 0
  private x = 0

  constructor(private readonly viewport: HTMLElement) {}

  /** Takes the rows and preview now in the viewport; `step` is the side the preview waits on. */
  hold(step: 1 | -1): void {
    this.drop()
    const width = this.viewport.clientWidth
    this.viewport.dataset.spaceSwiping = 'moving'
    this.layers = [...this.viewport.children].flatMap((element) => {
      if (!(element instanceof HTMLElement) || element.matches('[data-space-swipe-fixed]')) {
        return []
      }
      const isPreview = element.matches('[data-space-swipe-preview]')
      return [{ element, base: isPreview ? step * width : 0 }]
    })
    this.paint()
  }

  follow(x: number): void {
    this.x = x
    this.frame ||= requestAnimationFrame(() => {
      this.frame = 0
      this.paint()
    })
  }

  /** Runs on the compositor, so opening a workspace meanwhile cannot make it stutter. */
  settle(to: number, speed: number): { duration: number; started: Promise<unknown> } {
    cancelAnimationFrame(this.frame)
    this.frame = 0
    const offsets = settleOffsets(this.x, to, speed)
    const duration = (offsets.length - 1) * FRAME_MS
    this.animations = this.layers.map(({ element, base }) =>
      element.animate(
        offsets.map((x) => ({ transform: at(base + x) })),
        { duration, fill: 'forwards' }
      )
    )
    this.x = to
    const started = Promise.all(this.animations.map(({ ready }) => ready))
    // A swipe that catches the slide before its first frame rejects this.
    started.catch(() => {})
    return { duration, started }
  }

  /** Puts the rows back under the preview, which hides them until they have painted. */
  cover(): void {
    for (const { element } of this.layers) {
      element.style.transform = element.matches('[data-space-swipe-preview]') ? at(0) : ''
    }
    this.stopAnimations()
  }

  drop(): void {
    cancelAnimationFrame(this.frame)
    this.frame = 0
    for (const { element } of this.layers) {
      element.style.transform = ''
    }
    this.stopAnimations()
    this.layers = []
    this.x = 0
    delete this.viewport.dataset.spaceSwiping
  }

  private paint(): void {
    for (const { element, base } of this.layers) {
      element.style.transform = at(base + this.x)
    }
  }

  private stopAnimations(): void {
    this.animations.forEach((animation) => animation.cancel())
    this.animations = []
  }
}
