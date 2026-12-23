import { expect, it } from 'vitest'
import html from '../index.html?raw'

// iOS 27 shifts home-screen apps that draw behind the status bar and leaves a dead strip at the bottom of the screen
// (bugs.webkit.org 313800). Read by iOS only when the icon is added.
it('does not ask iOS to draw behind the status bar', () => {
  expect(html).toContain('apple-mobile-web-app-capable')
  expect(html).not.toContain('black-translucent')
})
