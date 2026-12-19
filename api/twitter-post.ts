// GET /api/twitter-post?id=<post id>
//
// Twitter only lets its own pages read a tweet's details from the browser, so
// this asks Twitter's public embed service on the browser's behalf and answers
// with the tweet's media links. Since December 2026 that service refuses most
// server requests (403), so when it does, the same question goes to FxTwitter,
// a public service that reads tweets for link previews. Only the tweet's number
// goes to either. Nothing is stored or logged here. The media files themselves
// are fetched by the browser straight from Twitter's servers.
//
// Self-contained on purpose: Vercel runs this file as its own function, so it
// imports only types (which disappear when compiled).
import type { MediaVariant, PostMedia, XPost } from '../src/lib/twitter-media'

const SYNDICATION = 'https://cdn.syndication.twimg.com/tweet-result'
const FXTWITTER = 'https://api.fxtwitter.com/status/'
const MEDIA_HOSTS = new Set(['video.twimg.com', 'pbs.twimg.com'])

/** The token Twitter's own embed script sends with each request. */
export function syndicationToken(id: string): string {
  return ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '')
}

interface RawVariant {
  content_type?: string
  url?: string
  bitrate?: number
}

interface RawMedia {
  type?: string
  media_url_https?: string
  original_info?: { width?: number; height?: number }
  video_info?: { duration_millis?: number; variants?: RawVariant[] }
}

interface RawTweet {
  __typename?: string
  id_str?: string
  text?: string
  user?: { name?: string; screen_name?: string }
  mediaDetails?: RawMedia[]
  quoted_tweet?: RawTweet
}

function isMediaUrl(url: string | undefined): url is string {
  if (!url) return false
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && MEDIA_HOSTS.has(u.hostname)
  } catch {
    return false
  }
}

/** The original-size copy of a photo: ".../media/abc.jpg" becomes ".../media/abc?format=jpg&name=orig". */
export function originalPhoto(url: string): string {
  const u = new URL(url)
  const match = u.pathname.match(/^(.*)\.(jpe?g|png|webp)$/i)
  if (!match) return url
  return `${u.origin}${match[1]}?format=${match[2].toLowerCase()}&name=orig`
}

function toMedia(raw: RawMedia): PostMedia | null {
  const preview = raw.media_url_https
  if (!isMediaUrl(preview)) return null
  const width = raw.original_info?.width ?? 0
  const height = raw.original_info?.height ?? 0

  if (raw.type === 'photo') {
    return { kind: 'photo', preview, width, height, variants: [{ url: originalPhoto(preview), width, height, bitrate: 0 }] }
  }
  if (raw.type !== 'video' && raw.type !== 'animated_gif') return null

  const variants: MediaVariant[] = (raw.video_info?.variants ?? [])
    .filter((v): v is RawVariant & { url: string } => v.content_type === 'video/mp4' && isMediaUrl(v.url))
    .map((v) => {
      // Sizes are in the path, as in /vid/1280x720/; a GIF has one variant at the original size.
      const size = v.url.match(/\/(\d+)x(\d+)\//)
      return {
        url: v.url,
        width: size ? Number(size[1]) : width,
        height: size ? Number(size[2]) : height,
        bitrate: v.bitrate ?? 0,
      }
    })
    .sort((a, b) => b.width * b.height - a.width * a.height || b.bitrate - a.bitrate)
  if (!variants.length) return null

  return {
    kind: raw.type === 'animated_gif' ? 'gif' : 'video',
    preview,
    width,
    height,
    durationMs: raw.video_info?.duration_millis,
    variants,
  }
}

function mediaOf(tweet: RawTweet | undefined): PostMedia[] {
  return (tweet?.mediaDetails ?? []).map(toMedia).filter((m): m is PostMedia => m !== null)
}

/** The parts of Twitter's answer the page needs, or null when it isn't a readable tweet. */
export function toPost(raw: RawTweet): XPost | null {
  if (raw.__typename !== 'Tweet' || !raw.id_str) return null
  let media = mediaOf(raw)
  let source = raw
  let fromQuote = false
  if (!media.length && raw.quoted_tweet) {
    const quoted = mediaOf(raw.quoted_tweet)
    if (quoted.length) {
      media = quoted
      source = raw.quoted_tweet
      fromQuote = true
    }
  }
  return {
    id: source.id_str ?? raw.id_str,
    author: { name: source.user?.name ?? '', handle: source.user?.screen_name ?? '' },
    text: raw.text ?? '',
    fromQuote,
    media,
  }
}

interface FxMedia {
  type?: string
  url?: string
  thumbnail_url?: string
  width?: number
  height?: number
  duration?: number
  variants?: RawVariant[]
}

interface FxTweet {
  id?: string
  text?: string
  author?: { name?: string; screen_name?: string }
  media?: { all?: FxMedia[] }
  quote?: FxTweet
}

/** A photo link without FxTwitter's "?name=orig", which the page would otherwise double up when it asks for a smaller size. */
function bareUrl(url: string | undefined): string | undefined {
  if (!url) return url
  try {
    const u = new URL(url)
    return `${u.origin}${u.pathname}`
  } catch {
    return undefined
  }
}

function fromFxMedia(m: FxMedia): RawMedia {
  const isPhoto = m.type === 'photo'
  return {
    type: m.type === 'gif' ? 'animated_gif' : m.type,
    media_url_https: isPhoto ? bareUrl(m.url) : m.thumbnail_url,
    original_info: { width: m.width, height: m.height },
    video_info: isPhoto
      ? undefined
      : {
          // FxTwitter gives seconds, and 0 for GIFs, whose length it doesn't know.
          duration_millis: m.duration ? Math.round(m.duration * 1000) : undefined,
          variants: m.variants?.length ? m.variants : [{ content_type: 'video/mp4', url: m.url }],
        },
  }
}

/** FxTwitter's answer in the shape of Twitter's own, so toPost reads both. */
export function fromFxTweet(fx: FxTweet): RawTweet {
  return {
    __typename: 'Tweet',
    id_str: fx.id,
    text: fx.text,
    user: { name: fx.author?.name, screen_name: fx.author?.screen_name },
    mediaDetails: (fx.media?.all ?? []).map(fromFxMedia),
    quoted_tweet: fx.quote ? fromFxTweet(fx.quote) : undefined,
  }
}

function json(body: unknown, status: number, cache: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache },
  })
}

const NO_STORE = 'no-store'

const UNANSWERED = 'Twitter didn’t answer. Try again in a moment.'
const MISSING = 'That tweet doesn’t exist, was deleted, or is from a private account.'

type Outcome = { tweet: RawTweet } | { missing: true } | { failed: true }

async function askTwitter(id: string): Promise<Outcome> {
  try {
    const url = `${SYNDICATION}?id=${id}&lang=en&token=${syndicationToken(id)}`
    // The timeout covers reading the body as well as the headers.
    const upstream = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(3000) })
    if (upstream.status === 404) return { missing: true }
    if (!upstream.ok) return { failed: true }
    const body: unknown = await upstream.json()
    // Anything but an object is as good as no answer.
    return body && typeof body === 'object' ? { tweet: body as RawTweet } : { failed: true }
  } catch {
    // A network error, the timeout, or a reply that isn't JSON.
    return { failed: true }
  }
}

async function askFxTwitter(id: string): Promise<Outcome> {
  try {
    const upstream = await fetch(`${FXTWITTER}${id}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(5000) })
    // 404 is a missing tweet, 401 one from a private account.
    if (upstream.status === 404 || upstream.status === 401) return { missing: true }
    if (!upstream.ok) return { failed: true }
    const body = (await upstream.json()) as { tweet?: FxTweet }
    return body.tweet ? { tweet: fromFxTweet(body.tweet) } : { failed: true }
  } catch {
    return { failed: true }
  }
}

export async function GET(request: Request): Promise<Response> {
  const id = new URL(request.url).searchParams.get('id') ?? ''
  if (!/^\d{1,20}$/.test(id)) return json({ error: 'That isn’t a tweet link.' }, 400, NO_STORE)

  let outcome = await askTwitter(id)
  if ('failed' in outcome) outcome = await askFxTwitter(id)
  // Failures aren't cached, so a retry asks again.
  if ('failed' in outcome) return json({ error: UNANSWERED }, 502, NO_STORE)
  if ('missing' in outcome) return json({ error: MISSING }, 404, 'public, s-maxage=60')

  const raw = outcome.tweet
  if (raw.__typename === 'TweetTombstone') {
    return json({ error: 'Twitter only shows this tweet to signed-in people, often because it’s marked sensitive.' }, 404, 'public, s-maxage=60')
  }
  const post = toPost(raw)
  if (!post) return json({ error: MISSING }, 404, 'public, s-maxage=60')
  // Media links stay valid for a long time, so a short shared cache spares Twitter repeat requests.
  return json(post, 200, 'public, s-maxage=300, stale-while-revalidate=600')
}
