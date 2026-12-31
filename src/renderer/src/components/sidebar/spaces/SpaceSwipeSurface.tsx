import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { HISTORY_SWIPE_TRIGGER_DISTANCE } from '#shared/history-swipe/history-swipe-gesture'
import type { SpaceSwipeUpdate } from '#shared/history-swipe/space-swipe'
import { usePrefersReducedMotion } from '@/hooks/theme/usePrefersReducedMotion'
import { hasSpaces, neighborSpace, type Space } from '@/lib/spaces/space-layout'
import { drawSpacePreview } from './space-previews'
import { offerSpaceSlide, setHeadingSpaceId } from './space-slide'
import { beforeSpaceChange, readSpaces, useSpaces } from '@/lib/spaces/space-storage'
import { rubberBand, SpaceStrip } from './space-swipe-motion'
import { showNeighborSpace, showSpace, startSpaceChange } from './space-switching'
import { captureSpaceView, restoreSpaceScroll } from './space-view-snapshots'
import { SpaceContextMenu } from './SpaceContextMenu'
import { SpacePreview } from './SpacePreview'
import { SpaceTitle } from './SpaceTitle'
import './space-swipe.css'

/** A short fast swipe changes Space too, as it does between macOS desktops. */
const FLICK_SPEED = 0.5
const FLICK_DISTANCE = 30
const SPEED_WINDOW_MS = 80

type Preview = {
  space: Space
  step: 1 | -1
  top: number
  bottom: number
  viewport: HTMLElement
}

function useSpaceViewMemory(
  titleRef: RefObject<HTMLDivElement | null>,
  activeId: string,
  on: boolean
): void {
  const shownId = useRef(activeId)
  useLayoutEffect(() => {
    const viewport = titleRef.current?.parentElement
    const changed = shownId.current !== activeId
    shownId.current = activeId
    if (!viewport || !changed) {
      return
    }
    restoreSpaceScroll(activeId, viewport)
    // A list that just mounted has no height to scroll until the next frame.
    const frame = requestAnimationFrame(() => restoreSpaceScroll(activeId, viewport))
    return () => cancelAnimationFrame(frame)
  }, [activeId, titleRef])

  useEffect(() => {
    if (!on) {
      return
    }
    return beforeSpaceChange(() => {
      const viewport = titleRef.current?.parentElement
      if (viewport) {
        // The rows on screen: deleting a Space makes another one active before they change.
        captureSpaceView(shownId.current, viewport)
      }
    })
  }, [on, titleRef])
}

function PreviewLayer({ space, step, top, bottom, viewport }: Preview): React.ReactPortal {
  return createPortal(
    <div
      inert
      aria-hidden
      data-space-swipe-preview={step === 1 ? 'next' : 'previous'}
      className="absolute inset-x-0 z-30 flex flex-col overflow-hidden bg-worktree-sidebar"
      style={{ top, bottom }}
    >
      <SpacePreview key={space.id} space={space} />
    </div>,
    // Last in the viewport, so a query for the list finds the live one before its copy.
    viewport
  )
}

export function SpaceSwipeSurface(): React.JSX.Element | null {
  const { layout, active } = useSpaces()
  const on = hasSpaces(layout)
  const reducedMotion = usePrefersReducedMotion()
  const titleRef = useRef<HTMLDivElement>(null)
  const [preview, setPreview] = useState<Preview | null>(null)

  useSpaceViewMemory(titleRef, active.id, on)

  useEffect(() => {
    if (!on) {
      return
    }
    /** How far past the edge the fingers went, where the list could not follow. */
    let overshoot = 0
    let samples: { travel: number; at: number }[] = []
    let step: 1 | -1 | null = null
    let pictured: Space | null = null
    let strip: SpaceStrip | null = null
    let settling: ReturnType<typeof setTimeout> | undefined
    let finish: (() => void) | null = null
    const drawn = new Set<string>()

    const clear = (): void => {
      strip?.drop()
      strip = null
      step = null
      samples = []
      drawn.clear()
      setPreview(null)
    }

    // A new swipe during the slide takes effect at once instead of being dropped.
    const finishNow = (): void => {
      clearTimeout(settling)
      const done = finish
      finish = null
      done?.()
    }

    // Something newer can list another Space or stay here; the slide must not cover either.
    const stopSlide = (): void => {
      if (finish) {
        clearTimeout(settling)
        finish = null
        setHeadingSpaceId(null)
        clear()
      }
    }

    const neighborAt = (side: 1 | -1): Space | null => {
      const { layout, active } = readSpaces()
      return neighborSpace(layout, active.id, side)
    }

    const bringIn = (viewport: HTMLElement, neighbor: Space | null, side: 1 | -1): SpaceStrip => {
      step = side
      pictured = neighbor
      // Fingers that go back and forth cross the middle often; one picture per swipe is enough.
      if (neighbor && !drawn.has(neighbor.id)) {
        drawn.add(neighbor.id)
        drawSpacePreview(neighbor, viewport)
      }
      const titleTop = titleRef.current?.getBoundingClientRect().top ?? 0
      const top = titleTop - viewport.getBoundingClientRect().top + viewport.scrollTop
      // A short window scrolls all of this, and the preview has to reach its lower edge.
      const bottom = -viewport.scrollTop
      flushSync(() =>
        setPreview(neighbor ? { space: neighbor, step: side, top, bottom, viewport } : null)
      )
      const current = strip ?? new SpaceStrip(viewport)
      strip = current
      current.hold(side)
      return current
    }

    /** `speed` is the fingers', in px per ms. */
    const slideIn = (sliding: SpaceStrip, neighbor: Space, side: 1 | -1, speed: number): void => {
      const width = titleRef.current?.parentElement?.clientWidth ?? 0
      const { duration, started } = sliding.settle(-side * width, -speed)
      const change = startSpaceChange(neighbor.id, stopSlide)
      setHeadingSpaceId(neighbor.id)
      // Once the slide runs on its own, the workspace can open beside it.
      void started.then(change.openPlace, () => {})
      finish = () => {
        step = null
        let shown = false
        flushSync(() => {
          shown = change.showList()
        })
        setHeadingSpaceId(null)
        if (!shown) {
          clear()
          return
        }
        sliding.cover()
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (strip === sliding && step === null) {
              clear()
            }
          })
        )
      }
      settling = setTimeout(finishNow, duration)
    }

    const slideTo = (spaceId: string): boolean => {
      finishNow()
      const viewport = titleRef.current?.parentElement
      const { layout, active } = readSpaces()
      const target = layout.spaces.find((space) => space.id === spaceId)
      if (!viewport || !target || target.id === active.id || reducedMotion) {
        return false
      }
      clear()
      const side = layout.spaces.indexOf(target) > layout.spaces.indexOf(active) ? 1 : -1
      slideIn(bringIn(viewport, target, side), target, side, 0)
      return true
    }

    const move = (fingers: number): void => {
      const viewport = titleRef.current?.parentElement
      if (!viewport) {
        return
      }
      let travel = fingers - overshoot
      const side = travel < 0 ? -1 : 1
      const neighbor = neighborAt(side)
      const past = Math.abs(travel) - viewport.clientWidth
      if (neighbor && past > 0) {
        overshoot += side * past
        travel -= side * past
      }
      const now = performance.now()
      samples = [...samples.filter(({ at }) => now - at < SPEED_WINDOW_MS), { travel, at: now }]
      if (reducedMotion) {
        return
      }
      // The Space can change under the fingers, and with it the neighbor.
      const isPictured = step === side && pictured?.id === neighbor?.id
      const held = isPictured && strip ? strip : bringIn(viewport, neighbor, side)
      held.follow(neighbor ? -travel : -rubberBand(travel))
    }

    const end = (cancelled: boolean): void => {
      overshoot = 0
      const last = samples.at(-1)
      const first = samples[0]
      const viewport = titleRef.current?.parentElement
      if (!last || !viewport) {
        clear()
        return
      }
      const side = last.travel < 0 ? -1 : 1
      const neighbor = neighborAt(side)
      // Fingers that rested before lifting leave no speed behind.
      const elapsed = Math.max(last.at - first.at, performance.now() - last.at)
      const speed = elapsed > 0 ? (last.travel - first.travel) / elapsed : 0
      const onward = speed * side
      const distance = Math.abs(last.travel)
      const commits =
        !cancelled &&
        neighbor !== null &&
        onward > -FLICK_SPEED &&
        (distance >= Math.min(HISTORY_SWIPE_TRIGGER_DISTANCE, viewport.clientWidth / 2) ||
          (onward >= FLICK_SPEED && distance >= FLICK_DISTANCE))
      samples = []
      if (!strip) {
        if (commits) {
          showSpace(neighbor.id)
        }
        return
      }
      if (commits) {
        slideIn(strip, neighbor, side, speed)
        return
      }
      finish = clear
      settling = setTimeout(finishNow, strip.settle(0, neighbor ? -speed : 0).duration)
    }

    const unsubscribe = window.api.ui.onSpaceSwipe((update: SpaceSwipeUpdate) => {
      if (update.kind === 'step') {
        finishNow()
        showNeighborSpace(update.step)
      } else if (update.kind === 'end') {
        end(update.cancelled)
      } else {
        finishNow()
        move(update.travel)
      }
    })
    const stopSlides = offerSpaceSlide(slideTo)
    const stopWatching = beforeSpaceChange(stopSlide)
    return () => {
      unsubscribe()
      stopWatching()
      stopSlides()
      // Outside the cleanup, as finishing a change renders at once.
      queueMicrotask(() => {
        finishNow()
        clear()
      })
    }
  }, [on, reducedMotion])

  if (!on) {
    return null
  }
  return (
    <>
      <SpaceContextMenu space={active}>
        <div ref={titleRef} className="shrink-0">
          <SpaceTitle space={active} />
        </div>
      </SpaceContextMenu>
      {preview ? <PreviewLayer {...preview} /> : null}
    </>
  )
}
