// What's new: changes in plain words, written by hand. CHANGELOG.md is made
// from commit messages and reads like them, so it isn't shown to people.
//
// Add new entries at the top. Give each one an id that never changes; the
// header shows a dot until the newest id has been seen.

export interface Update {
  /** Stable and unique; the newest one seen is remembered. */
  id: string
  /** ISO date, yyyy-MM-dd. */
  date: string
  title: string
  items: string[]
  fixes?: string[]
}

export const UPDATES: Update[] = [
  {
    id: '2026-12-jawi-translator',
    date: '2026-12-25',
    title: 'New tool: Jawi Translator',
    items: [
      'Type Malay in Rumi and get it in Jawi, using dictionary spellings instead of swapping letters.',
      'Words with more than one spelling are marked, so you can pick the one you mean. Best guesses are marked too, so you know what to check.',
    ],
  },
  {
    id: '2026-12-many-fixes',
    date: '2026-12-25',
    title: 'Lots of small fixes',
    items: [
      'Spin the Wheel: opening someone’s link no longer replaces your own list. You choose which one to keep.',
      'Timezone Converter: pick hours with the keyboard. Hold Shift to pick a range.',
      'World Clock and Timezone Converter: the buttons to move and remove a city now show on touch screens.',
    ],
    fixes: [
      'Spin the Wheel: links work with commas and percent signs, and a removed winner can’t come back.',
      'Morse Code Generator: pauses between letters and words are now the right length.',
      'Date Difference: three days no longer shows as “2 days, 23 hours”.',
      'Sorter: sorting a column that mixes numbers and text always gives the same order.',
      'Unit Converter: very large answers no longer lose part of their size.',
      'BMI Calculator: closing the share menu leaves your clipboard alone, and opening a shared link keeps your saved numbers.',
      'World Clock: tapping a timezone on the globe keeps its time on screen.',
      'Markdown Previewer: drag the divider on a phone, and select text in the preview.',
    ],
  },
  {
    id: '2026-12-image-colour-fixes',
    date: '2026-12-25',
    title: 'Image and colour fixes',
    items: [
      'Image Converter and Colour Picker keep your picture, and your whole batch, when you switch tabs.',
      'You can drag in every colour picker on a touch screen.',
      'Image Converter: with an exact-size preset, the crop box now keeps the preset’s shape.',
    ],
    fixes: [
      'Image Converter: a ZIP could lose an image when two files ended up with the same name.',
      'Image Converter: pictures over 8,000 pixels came out stretched, and rotating with “Original” chosen cut part of the picture off.',
      'More TIFF files open.',
      'Colour Picker: the picked pixel is the one under the pointer, image palettes show true colours, and swap goes back to the colour you had before.',
      'Favicon Generator: it no longer offers blank icons when nothing is typed.',
    ],
  },
  {
    id: '2026-12-qr-fixes',
    date: '2026-12-25',
    title: 'QR code fixes',
    items: [
      'The border is now measured in the code’s own squares, and the preview shows exactly what you download.',
      'Copy PNG and HTML embed now use the size you picked.',
    ],
    fixes: [
      'Wi-Fi codes now work when the name or password has a character like ; or :, and the suggested file name uses only the network name.',
    ],
  },
  {
    id: '2026-12-text-case-long-text',
    date: '2026-12-25',
    title: 'Long texts in Text Case',
    items: ['Text Case Converter: typing no longer stalls when your text is very long.'],
  },
  {
    id: '2026-12-batch-only-new',
    date: '2026-12-25',
    title: 'Faster image batches',
    items: ['Image Converter: adding images to a finished batch now converts only the new ones.'],
  },
  {
    id: '2026-12-smaller-updates',
    date: '2026-12-25',
    title: 'Smaller updates',
    items: ['When a new version of the site is ready, your browser now downloads only the files that changed.'],
  },
  {
    id: '2026-12-morse-long-messages',
    date: '2026-12-25',
    title: 'Long Morse messages',
    items: ['Morse Code Generator: typing stays quick when your message is long.'],
  },
  {
    id: '2026-12-twitter-lookups-again',
    date: '2026-12-19',
    title: 'Twitter links open again',
    items: [
      'The Twitter downloader said “Twitter didn’t answer” for every link, because Twitter stopped answering our server. When that happens it now asks FxTwitter, a public tweet reader, instead. Only the tweet’s number goes there, and the privacy page now says so.',
    ],
  },
  {
    id: '2026-11-quieter-tools',
    date: '2026-11-14',
    title: 'A quieter toolbox',
    items: [
      'Closer sidebar rows, clearer labels and softer colours around your tools.',
      'The home page and tweet results appear together, with no waiting for each card. Both reduced-motion settings skip entrances.',
      'An asterisk on the home page explains how the Twitter downloader uses the server. Hover over it or tap it to read more.',
    ],
  },
  {
    id: '2026-11-twitter-video-gif-downloader',
    date: '2026-11-13',
    title: 'Save videos and GIFs from Twitter',
    items: [
      'New: Twitter Video/GIF Downloader. Paste a tweet link and save its videos in the quality you choose, its photos at full size, and its GIFs as MP4 or a real .gif. Pick the frame rate, size and part of the clip before you download it.',
    ],
  },
  {
    id: '2026-11-tools-together',
    date: '2026-11-10',
    title: 'Tools that work together',
    items: [
      'Search answers as you type. Try “10 km to mi”, “#1e90ff”, a Unix timestamp or “20% of 150”, then press Enter to copy the answer.',
      'Search finds tools by file type too, such as “png to ico” or “.md”.',
      'Drop or paste a file on the home page, or into search, to see which tools can open it.',
      'Send a converted image straight to Favicon Generator, Palang IC or Colour Picker, and a colour from Colour Picker to a QR code.',
      'The site works offline after your first visit. When a new version is ready, you choose when to reload.',
      'Favicon Generator takes a dropped image, and Palang IC a pasted photo.',
    ],
    fixes: [
      'World Clock no longer keeps retrying the time zone map when it can’t load, and the emoji picker can try again after a failure.',
      'Palang IC handles front and back photos added at the same time.',
      'Morse Code Generator: pausing, editing while paused and changing the speed now work as you’d expect.',
      'Image Converter keeps your image open if a new one can’t be opened.',
    ],
  },
  {
    id: '2026-10-image-formats',
    date: '2026-10-24',
    title: 'More image formats',
    items: ['Image Converter saves GIF, BMP, TIFF and ICO, as well as PNG, JPEG, WebP, AVIF and JPEG XL.'],
  },
  {
    id: '2026-10-accessibility',
    date: '2026-10-23',
    title: 'Accessibility settings',
    items: [
      'Larger text, an easier-to-read or dyslexia-friendly font, more text spacing, higher contrast, underlined links and less motion, from the button at the top of every page.',
    ],
  },
]

export const SEEN_KEY = 'utilities.my-whats-new-seen'

/** Whether there's an update newer than the last one seen. */
export function hasUnseen(updates: Update[], seenId: string | null): boolean {
  return updates.length > 0 && updates[0].id !== seenId
}

export function readSeen(): string | null {
  try {
    return localStorage.getItem(SEEN_KEY)
  } catch {
    return null
  }
}

export function markSeen(updates: Update[]): void {
  if (!updates.length) return
  try {
    localStorage.setItem(SEEN_KEY, updates[0].id)
  } catch {
    // Storage unavailable: the dot just comes back next visit.
  }
}
