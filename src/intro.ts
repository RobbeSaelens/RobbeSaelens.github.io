/**
 * The splash screen's spiral, loaded from index.html before the app.
 *
 * The splash itself (the terminal lines, the bar, the fade-out) lives in index.html,
 * decided before first paint so it never flashes. This module only adds the tunnel
 * behind it: LineSpiral from React Bits (src/intro/lineSpiral.ts), ported to a plain
 * module because the splash is up long before Vue mounts.
 *
 * It takes over only if it can: a real GPU (gpu.ts; a shader on the CPU would stutter),
 * WebGL2, and a first frame within half a second. Otherwise the plain splash stays and
 * ends after its own second, as before. With reduced motion none of this runs.
 *
 * Once it has taken over, the splash waits for the tunnel: it ends on a click, a tap or
 * a key (a wave of light down the tunnel, then the page blends through it), and by
 * itself after about two and a half seconds.
 */
import { hasGpuWebGL } from './gpu'
import { setCovering } from './covered'
import { mountLineSpiral, type LineSpiral } from './intro/lineSpiral'

declare global {
  interface Window {
    __introTimer?: number
    /** index.html's hand-off: `end` closes the splash, `skip` is what a click calls. */
    __intro?: { end: () => void; skip: () => void }
  }
}

/** How long the tunnel runs by itself before the page comes through. */
const RUN = 2500
/** After a click: long enough for the wave to leave the tunnel, short enough to feel instant. */
const BURST = 180
/** No first frame by then (a slow shader compile): the plain splash keeps its own timing. */
const READY_BUDGET = 600

const root = document.documentElement

function run() {
  const hand = window.__intro
  if (!hand) return
  if (!root.classList.contains('intro-play') || root.classList.contains('intro-done')) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  if (!window.WebGL2RenderingContext || !hasGpuWebGL()) return

  const container = document.getElementById('intro-spiral')
  if (!container) return

  const dark = root.classList.contains('dark')
  let spiral: LineSpiral | null = null
  let taken = false
  let endTimer = 0

  /** The tunnel is really drawing: the splash becomes its own thing. */
  const takeOver = () => {
    // Clicked away before the first frame: the splash is already going, leave it alone
    if (taken || !spiral || root.classList.contains('intro-done')) return
    taken = true
    // The page behind keeps still while nobody can see it (the background, the hero sweep)
    setCovering('intro', true)
    clearTimeout(window.__introTimer)
    root.classList.add('intro-spiral')
    // A click, a tap or a key: a wave down the tunnel, then the page comes through it
    hand.skip = () => {
      spiral?.burst()
      clearTimeout(endTimer)
      endTimer = window.setTimeout(hand.end, BURST)
    }
    endTimer = window.setTimeout(hand.skip, RUN)
  }

  spiral = mount(container, dark, takeOver)
  if (!spiral) return

  // No frame in time: give the splash back, exactly as it was without this module
  const giveUp = window.setTimeout(() => {
    if (taken) return
    spiral?.destroy()
    spiral = null
  }, READY_BUDGET)

  /** Gone from the page: nothing left running. */
  const stop = () => {
    clearTimeout(giveUp)
    clearTimeout(endTimer)
    splash?.removeEventListener('transitionend', onEnded)
    ended.disconnect()
    setCovering('intro', false)
    spiral?.destroy()
    spiral = null
  }

  // Once the splash has ended it fades out, and the tunnel goes with it. `transitionend`
  // is the moment nothing of it shows any more; a hidden tab never runs it, so a timer
  // closes it either way.
  const splash = document.getElementById('intro')
  const onEnded = (event: TransitionEvent) => {
    if (event.target === splash && event.propertyName === 'opacity') stop()
  }
  splash?.addEventListener('transitionend', onEnded)

  const ended = new MutationObserver(() => {
    if (!root.classList.contains('intro-done')) return
    ended.disconnect()
    window.setTimeout(stop, 1200)
  })
  ended.observe(root, { attributes: true, attributeFilter: ['class'] })
  // It may have ended between the mount and here (a click in the first moment)
  if (root.classList.contains('intro-done')) {
    ended.disconnect()
    window.setTimeout(stop, 1200)
  }
}

/**
 * The tunnel in the site's teals: ink on the light theme, light on the dark one. Few
 * lines and layers, so it reads as a tunnel at a glance and costs little on a phone.
 */
function mount(container: HTMLElement, dark: boolean, onReady: () => void) {
  return mountLineSpiral(container, {
    colors: dark ? ['#ccfbf1', '#2dd4bf', '#0d9488'] : ['#5eead4', '#0d9488', '#134e4a'],
    lines: 6,
    layers: 3,
    twist: 1.1,
    speed: 1.15,
    spin: 0.18,
    thickness: dark ? 1 : 1.2,
    warp: 0.5,
    streaks: 0.7,
    glow: dark ? 0.75 : 0.5,
    brightness: dark ? 1 : 1.1,
    fade: 0.35,
    lightMode: !dark,
    // The splash sends the wave itself when it ends, so a click gives one, not two
    clickBurst: false,
    dpr: 1.5,
    onReady,
  })
}

run()
