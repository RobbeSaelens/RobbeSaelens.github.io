import { expect, test, type Page } from '@playwright/test'

/**
 * The splash screen (index.html) and the tunnel behind it (LineSpiral, through
 * src/intro.ts): it plays once per session on the home page, it always ends — by itself,
 * on a click or on a key — and when it does, nothing of it is left running: no canvas, no
 * WebGL context, and the page is no longer "covered" (the background draws again).
 *
 * The inline script never plays the intro for a headless browser (the user agent gives it
 * away), so these tests ask for a real one. Every other spec sets `intro-seen`, so the
 * splash is skipped there; that contract is checked here too.
 */

const CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

test.use({ userAgent: CHROME })

/**
 * Pretends the headless browser's software WebGL is a GPU (gpu.ts reads the renderer's
 * name), so the spiral is allowed to mount at all.
 */
async function pretendGpu(page: Page) {
  await page.addInitScript(() => {
    const UNMASKED_RENDERER_WEBGL = 0x9246
    const getParameter = WebGLRenderingContext.prototype.getParameter
    WebGLRenderingContext.prototype.getParameter = function (
      this: WebGLRenderingContext,
      name: number,
    ) {
      return name === UNMASKED_RENDERER_WEBGL || name === this.RENDERER
        ? 'Test GPU'
        : getParameter.call(this, name)
    }
  })
}

/** What is left of the splash once it has ended. */
const leftovers = (page: Page) =>
  page.evaluate(() => ({
    canvases: document.querySelectorAll('#intro-spiral canvas').length,
    covered: document.documentElement.classList.contains('is-covered'),
  }))

test('the splash plays once per session and ends by itself', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('html')).toHaveClass(/intro-play/)
  // It is over within a few seconds, with or without the tunnel
  await expect(page.locator('html')).toHaveClass(/intro-done/, { timeout: 6000 })
  await expect(page.locator('#intro')).toBeHidden()
  await expect(page.locator('#main-content')).toBeVisible()

  // Once per session: a second visit shows the page at once
  await page.goto('/')
  await expect(page.locator('html')).toHaveClass(/intro-done/)
  await expect(page.locator('html')).not.toHaveClass(/intro-play/)
})

test('a click ends the splash and leaves nothing running', async ({ page }) => {
  await pretendGpu(page)
  await page.goto('/')
  await expect(page.locator('html')).toHaveClass(/intro-play/)
  await page.mouse.click(40, 40)
  await expect(page.locator('html')).toHaveClass(/intro-done/, { timeout: 3000 })
  // The fade-out and the clean-up that follows it
  await expect
    .poll(() => leftovers(page), { timeout: 4000 })
    .toEqual({
      canvases: 0,
      covered: false,
    })
})

test('a key ends the splash', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('html')).toHaveClass(/intro-play/)
  await page.keyboard.press('Escape')
  await expect(page.locator('html')).toHaveClass(/intro-done/, { timeout: 3000 })
})

test('without a GPU the plain splash is all there is', async ({ page }) => {
  // No pretendGpu: gpu.ts sees the software renderer, as a visitor without one would
  await page.goto('/')
  await expect(page.locator('html')).toHaveClass(/intro-done/, { timeout: 4000 })
  await expect(page.locator('html')).not.toHaveClass(/intro-spiral/)
  expect(await leftovers(page)).toEqual({ canvases: 0, covered: false })
})

test('reduced motion skips the splash', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.locator('html')).toHaveClass(/intro-done/)
  await expect(page.locator('html')).not.toHaveClass(/intro-play/)
  expect(await leftovers(page)).toEqual({ canvases: 0, covered: false })
})

test('the other pages never show it', async ({ page }) => {
  await page.goto('/projects')
  await expect(page.locator('html')).toHaveClass(/intro-done/)
  await expect(page.locator('html')).not.toHaveClass(/intro-play/)
})
