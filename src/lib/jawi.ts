// Malay in Rumi (Latin letters) to Jawi. Same language, different script, so
// this is a spelling job rather than a translation, and Jawi spelling can't be
// worked out letter by letter: it leaves many vowels unwritten, and which ones
// depends on the word and often on where it came from (makan ماکن, kata کات,
// besar بسر). So each word goes through three steps, most reliable first:
//
//   1. dictionary  the word's published spelling, from public/data/rumi-jawi.txt, which is
//                  built on the Rumi-Jawi word list by Mohd Zamri Murah, Michael Wayne Goodman and
//                  Faizah Binte Zakaria
//                  (https://github.com/goodmami/rumi-jawi)
//   2. derived     a dictionary word plus regular affixes (bukuku, disantuni)
//   3. spelled     the Jawi spelling rules, for names and words nothing else knows
//
// Each word reports which step produced it, so the page can say how far to
// trust it. Pure and dependency-free: the page fetches the dictionary and
// passes it in.

export type JawiDictionary = ReadonlyMap<string, readonly string[]>

export type JawiOrigin = 'dictionary' | 'derived' | 'spelled' | 'kept'

export interface JawiWord {
  kind: 'word'
  /** The word as typed. */
  text: string
  /** Lowercased, accent-free form, used as the key for dictionary lookups and user choices. */
  key: string
  /** Every known spelling, most likely first. More than one means the Rumi word is ambiguous. */
  options: readonly string[]
  origin: JawiOrigin
}

export interface JawiText {
  kind: 'text'
  /** Spaces, digits and punctuation, with punctuation already converted. */
  text: string
}

export type JawiToken = JawiWord | JawiText

export interface JawiOptions {
  /** Leave words the dictionary can't help with in Rumi, instead of spelling them by rule. */
  keepUnknown?: boolean
}

/** Parses the dictionary file: one word per line, `rumi<TAB>jawi[<TAB>other spelling...]`. */
export function parseJawiDictionary(data: string): JawiDictionary {
  const dict = new Map<string, readonly string[]>()
  for (const line of data.split('\n')) {
    const [rumi, ...spellings] = line.trimEnd().split('\t')
    if (rumi && spellings.length > 0) dict.set(rumi, spellings)
  }
  return dict
}

/** Lowercase, plain-letter form of a word: "Méja" → "meja", "Qur’an" → "qur'an". */
export function normaliseRumi(word: string): string {
  return word
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[‘’ʼ`]/g, "'")
    .toLowerCase()
}

// ---------------------------------------------------------------------------
// Affixes
// ---------------------------------------------------------------------------

const ALIF = 'ا'
const ALIF_HAMZA = 'أ'
const ALIF_MAQSURA = 'ى'
const HAMZA = 'ء'
const TA_MARBUTA = 'ة'
const REPEAT = '٢' // ٢, the Arabic-Indic two that marks a repeated word

const VOWELS = 'aiueo'
const isVowel = (ch: string | undefined) => ch !== undefined && VOWELS.includes(ch)

/**
 * The form a stem's spelling takes when something follows it. A stem ending in
 * the sound "a" often drops its alif (kata کات) and gets it back (katakan
 * کاتاکن); alif maqsurah turns into alif the same way, and ta marbutah, which
 * only stands at the very end of a word, becomes ta (zakatkan زکاتکن).
 */
function beforeSuffix(stem: string, jawi: string): string {
  if (jawi.endsWith(TA_MARBUTA)) return jawi.slice(0, -1) + 'ت'
  if (!stem.endsWith('a')) return jawi
  if (jawi.endsWith(ALIF_MAQSURA)) return jawi.slice(0, -1) + ALIF
  if (jawi.endsWith(ALIF) || jawi.endsWith(HAMZA)) return jawi
  return jawi + ALIF
}

const CLITICS: Record<string, string> = {
  nya: 'ڽ',
  ku: 'کو',
  mu: 'مو',
  lah: 'له',
  kah: 'که',
  tah: 'ته',
  kan: 'کن',
}

/** Adds a suffix to a stem's spelling. `stem` is its Rumi form, which decides the join. */
function addSuffix(stem: string, jawi: string, suffix: string): string {
  const base = beforeSuffix(stem, jawi)
  if (suffix === 'i') {
    // A hamzah separates two vowels: mula + i → مولاءي.
    return isVowel(stem[stem.length - 1]) ? base + HAMZA + 'ي' : base + 'ي'
  }
  if (suffix === 'an') {
    // baca + an → باچاءن, sapu + an → ساڤوان, bahagi + an → بهاݢين, ajar + an → اجرن.
    if (stem.endsWith('a')) return base + HAMZA + 'ن'
    if (stem.endsWith('u') || stem.endsWith('o')) return base + 'ان'
    return base + 'ن'
  }
  return base + CLITICS[suffix]
}

/** di-, ke- and se- put a hamzah on the alif of a vowel-initial word: di + ambil → دأمبيل. */
function addShortPrefix(prefix: string, jawi: string): string {
  return jawi.startsWith(ALIF) ? prefix + ALIF_HAMZA + jawi.slice(1) : prefix + jawi
}

/** Arabic spellings can leave out a vowel that Malay needs once a prefix moves onto it (ijmal اجمال → مڠيجمال). */
function restoreVowel(vowel: string, jawi: string): string {
  if ((vowel === 'u' || vowel === 'o') && !jawi.startsWith('و')) return 'و' + jawi
  if (vowel === 'i' && !jawi.startsWith('ي')) return 'ي' + jawi
  return jawi
}

/** ajar keeps its alif after meng- (مڠاجر) because "a" is an open syllable; ambil doesn't (مڠمبيل). */
function dropInitialAlif(root: string, jawi: string): string {
  if (!jawi.startsWith(ALIF)) return jawi
  if (root[0] === 'a' && !isVowel(root[1]) && isVowel(root[2])) return jawi
  return restoreVowel(root[0], jawi.slice(1))
}

/** Removes a root's first consonant after me- or pe-: pakai ڤاکاي → اکاي in مماکاي. */
function dropConsonant(root: string, jawi: string): string {
  return restoreVowel(root[1], jawi.slice(1))
}

type Reading = [rest: string, join: (jawi: string) => string]

/** me- and pe- change with the root's first sound, and p, t, s and k drop out: pakai → memakai. */
function nasalReadings(word: string, prefix: 'me' | 'pe'): Reading[] {
  if (!word.startsWith(prefix)) return []
  const head = prefix === 'me' ? 'م' : 'ڤ'
  const rest = word.slice(2)
  const out: Reading[] = []
  const after = (nasal: string) => (rest.startsWith(nasal) ? rest.slice(nasal.length) : null)

  const m = after('m')
  if (m) {
    if (/^[bfv]/.test(m)) out.push([m, (j) => head + 'م' + j])
    if (isVowel(m[0])) out.push(['p' + m, (j) => head + 'م' + dropConsonant('p' + m, j)])
  }
  const n = after('n')
  if (n) {
    if (/^(?:[cdjz]|sy)/.test(n)) out.push([n, (j) => head + 'ن' + j])
    if (isVowel(n[0])) out.push(['t' + n, (j) => head + 'ن' + dropConsonant('t' + n, j)])
  }
  const ng = after('ng')
  if (ng) {
    if (/^(?:[ghq]|kh)/.test(ng)) out.push([ng, (j) => head + 'ڠ' + j])
    if (isVowel(ng[0])) {
      out.push([ng, (j) => head + 'ڠ' + dropInitialAlif(ng, j)])
      out.push(['k' + ng, (j) => head + 'ڠ' + dropConsonant('k' + ng, j)])
    }
    // Single-syllable roots take menge-/penge-: cat → mengecat.
    if (ng.startsWith('e')) out.push([ng.slice(1), (j) => head + 'ڠ' + j])
  }
  const ny = after('ny')
  if (ny && isVowel(ny[0])) out.push(['s' + ny, (j) => head + 'ڽ' + dropConsonant('s' + ny, j)])
  if (/^(?:[lrmnwy]|ng|ny)/.test(rest)) out.push([rest, (j) => head + j])
  return out
}

const SUFFIXES = ['nya', 'lah', 'kah', 'tah', 'kan', 'ku', 'mu', 'an', 'i']

const SIMPLE_PREFIXES: Reading[] = [
  ['di', (j) => addShortPrefix('د', j)],
  ['ke', (j) => addShortPrefix('ک', j)],
  ['se', (j) => addShortPrefix('س', j)],
  ['ber', (j) => 'بر' + j],
  ['ter', (j) => 'تر' + j],
  ['per', (j) => 'ڤر' + j],
  ['ku', (j) => 'کو' + j],
  ['kau', (j) => 'کاو' + j],
]

/** Roots shorter than this aren't trusted: "bu" + "kan" shouldn't explain an unknown word. */
const MIN_ROOT = 3
const MAX_DEPTH = 3

/** Every way to read `word` as one affix on something shorter. Each `join` rebuilds the word's Jawi. */
function peelAffix(word: string): Reading[] {
  const out: Reading[] = []
  for (const suffix of SUFFIXES) {
    if (!word.endsWith(suffix)) continue
    const stem = word.slice(0, -suffix.length)
    // Bare -i explains too much: abadi isn't abad + i, and andai isn't anda + i.
    if (suffix === 'i' && (stem.endsWith('a') || stem.length < 4) && !/^(?:me|di|pe|te|be)/.test(stem)) continue
    out.push([stem, (jawi) => addSuffix(stem, jawi, suffix)])
  }
  for (const [prefix, join] of SIMPLE_PREFIXES) {
    if (word.startsWith(prefix)) out.push([word.slice(prefix.length), join])
  }
  out.push(...nasalReadings(word, 'me'), ...nasalReadings(word, 'pe'))
  return out
}

/**
 * Explains an unknown word as a known word plus affixes, or returns null. A
 * reading with one affix on a real word beats any that has to stack several,
 * so bergadai is ber + gadai rather than ber + gada + i.
 */
export function deriveJawi(word: string, dict: JawiDictionary, depth = 0): string | null {
  if (depth > MAX_DEPTH) return null
  const readings = peelAffix(word).filter(([rest]) => rest.length >= MIN_ROOT)
  for (const [rest, join] of readings) {
    const entry = dict.get(rest)
    if (entry) return join(entry[0])
  }
  for (const [rest, join] of readings) {
    const jawi = deriveJawi(rest, dict, depth + 1)
    if (jawi) return join(jawi)
  }
  return null
}

// ---------------------------------------------------------------------------
// Spelling rules
// ---------------------------------------------------------------------------

const CONSONANTS: Record<string, string> = {
  ng: 'ڠ', ny: 'ڽ', sy: 'ش', kh: 'خ', gh: 'غ',
  b: 'ب', c: 'چ', d: 'د', f: 'ف', g: 'ݢ', h: 'ه', j: 'ج', k: 'ک', l: 'ل', m: 'م',
  n: 'ن', p: 'ڤ', q: 'ق', r: 'ر', s: 'س', t: 'ت', v: 'ۏ', w: 'و', x: 'کس', y: 'ي', z: 'ز',
}

const SOUNDS = /ng|ny|sy|kh|gh|[a-z]/g

interface Syllable {
  onset: string
  vowel: string
  coda: string
}

/** Splits a word into syllables, with digraphs (ng, ny, sy, kh, gh) kept whole. */
function syllabify(word: string): Syllable[] {
  const units = word.match(SOUNDS) ?? []
  const out: Syllable[] = []
  let i = 0
  while (i < units.length) {
    const syl: Syllable = { onset: '', vowel: '', coda: '' }
    while (i < units.length && !isVowel(units[i])) syl.onset += units[i++]
    if (i === units.length) {
      // Trailing consonants belong to the previous syllable.
      if (out.length > 0) out[out.length - 1].coda += syl.onset
      else out.push(syl)
      break
    }
    syl.vowel = units[i++]
    // A consonant goes with the next syllable if a vowel follows it directly.
    while (i < units.length && !isVowel(units[i]) && !isVowel(units[i + 1])) syl.coda += units[i++]
    out.push(syl)
  }
  return out
}

function spellConsonants(cluster: string): string {
  return (cluster.match(SOUNDS) ?? []).map((c) => CONSONANTS[c] ?? '').join('')
}

function spellVowel(syllables: readonly Syllable[], i: number): string {
  const syl = syllables[i]
  const total = syllables.length
  const isLast = i === total - 1
  const open = syl.coda === ''

  if (syl.vowel === 'i') return 'ي'
  if (syl.vowel === 'u' || syl.vowel === 'o') return 'و'
  if (syl.vowel === 'e') {
    // Rumi doesn't mark which e this is. Earlier syllables are mostly pepet, which goes unwritten;
    // final ones are mostly taling. A word-final e in a long word is a loanword's ى (sosialisme).
    if (!isLast || syl.onset === '') return ''
    return open && total >= 3 ? ALIF_MAQSURA : 'ي'
  }
  if (syl.vowel !== 'a') return ''
  if (syl.onset === '') {
    // At the start of a word the alif is already there as the vowel's seat. After another a
    // the hamzah carries it alone (kerajaan کراجاءن).
    return i === 0 || syllables[i - 1].vowel === 'a' ? '' : ALIF
  }
  if (total === 1) return ALIF // dan دان
  if (!open) return ''
  if (!isLast) return ALIF
  // A final open "a" drops its alif after a plain open first syllable (kata کات, muka موک, tiga تيݢ),
  // and keeps it otherwise (bela بلا, hamba همبا, siapa سياڤا).
  const first = syllables[0]
  return total === 2 && first.coda === '' && first.vowel !== 'e' ? '' : ALIF
}

/** Final k is a glottal stop in native words and takes qaf; loanwords ending in -ik keep kaf. */
function spellCoda(syl: Syllable, isLast: boolean, total: number): string {
  if (!isLast || !syl.coda.endsWith('k')) return spellConsonants(syl.coda)
  const loan = syl.vowel === 'i' && total >= 3
  return spellConsonants(syl.coda.slice(0, -1)) + (loan ? 'ک' : 'ق')
}

/** Spells a word from the rules alone. A best guess: which e, and Arabic letters, can't be known from Rumi. */
export function spellJawi(word: string): string {
  const syllables = syllabify(word.replace(/[^a-z]/g, ''))
  let out = ''
  syllables.forEach((syl, i) => {
    const isLast = i === syllables.length - 1
    if (syl.onset === '') {
      const prev = syllables[i - 1]
      if (!prev) out += ALIF
      // Vowels that stay apart get a hamzah (lain لاءين). Only a word-final ai or au runs together
      // as one sound (pakai ڤاکاي).
      else if (prev.vowel === 'a' && (syl.vowel === 'a' || !isLast || syl.coda !== '')) out += HAMZA
    }
    out += spellConsonants(syl.onset) + spellVowel(syllables, i) + spellCoda(syl, isLast, syllables.length)
  })
  return out
}

// ---------------------------------------------------------------------------
// Whole words and text
// ---------------------------------------------------------------------------

const TRUST_ORDER: JawiOrigin[] = ['dictionary', 'derived', 'spelled', 'kept']

function leastTrusted(a: JawiOrigin, b: JawiOrigin): JawiOrigin {
  return TRUST_ORDER[Math.max(TRUST_ORDER.indexOf(a), TRUST_ORDER.indexOf(b))]
}

/** Enough for any real pair of words, while a long chain of hyphens can't multiply without end. */
const MAX_JOINED_OPTIONS = 12

/** Every way to spell the parts of a hyphenated word together, with each part's likeliest spelling first. */
function joinOptions(parts: readonly (readonly string[])[]): string[] {
  return parts.reduce<string[]>(
    (joined, options) => (joined.length === 0 ? [...options] : joined.flatMap((left) => options.map((right) => `${left}-${right}`))).slice(0, MAX_JOINED_OPTIONS),
    []
  )
}

function lookUpWord(key: string, dict: JawiDictionary): { options: readonly string[]; origin: JawiOrigin } {
  const entry = dict.get(key) ?? dict.get(key.replace(/'/g, ''))
  if (entry) return { options: entry, origin: 'dictionary' }

  // A word repeated whole takes ٢, as in the word list (cadangan-cadangan چادڠن٢). Any other pair is
  // written out with a hyphen. Either way the result is assembled, so it's never a dictionary spelling.
  if (key.includes('-')) {
    const parts = key.split('-').filter(Boolean)
    const results = parts.map((part) => lookUpWord(part, dict))
    const origin = results.map((r) => r.origin).reduce(leastTrusted, 'derived')
    if (parts.length === 2 && parts[0] === parts[1]) return { options: results[0].options.map((option) => option + REPEAT), origin }
    return { options: joinOptions(results.map((r) => r.options)), origin }
  }

  const bare = key.replace(/'/g, '')
  const derived = deriveJawi(bare, dict)
  if (derived) return { options: [derived], origin: 'derived' }
  return { options: [spellJawi(bare)], origin: 'spelled' }
}

/** Converts one normalised word. "buku2" counts as "buku-buku", as people write it in chat. */
export function convertJawiWord(key: string, dict: JawiDictionary): { options: readonly string[]; origin: JawiOrigin } {
  const shorthand = key.match(/^(.+)2$/)
  return shorthand ? lookUpWord(`${shorthand[1]}-${shorthand[1]}`, dict) : lookUpWord(key, dict)
}

const PUNCTUATION: Record<string, string> = { ',': '،', ';': '؛', '?': '؟' }

// Web and email addresses stay exactly as written, minus any punctuation that ends the sentence around them.
const ADDRESS = /(?:(?:https?:\/\/|www\.)\S*|[^\s@]+@[^\s@]+\.[^\s@]*)[^\s,;?.!:)'"]/gu

// Latin letters joined by hyphens and apostrophes, with an optional trailing 2. Anything else, such
// as digits or text that's already in Jawi, is left alone. An accent can be a separate mark after its letter.
const WORD = /(?<![\p{Script=Latin}\d])(?:\p{Script=Latin}\p{M}*)+(?:['‘’ʼ-](?:\p{Script=Latin}\p{M}*)+)*2?(?![\p{Script=Latin}\p{M}\d])/gu

const APOSTROPHE = /^['‘’ʼ]$/

/** Titles written with a closing apostrophe, which is part of the word even inside quotes. */
const APOSTROPHE_TITLES = new Set(['dato', 'to'])

/** Whether a single quote is open. Shared by the pieces of one text, since a quote can run past a web address. */
interface QuoteState {
  open: boolean
}

/** An acronym such as KL or MyKad's IC reads as letters, so spelling it as a word would mislead. */
const isAcronym = (word: string) => word.length >= 2 && word === word.toUpperCase() && word !== word.toLowerCase()

function convertPlainText(text: string): string {
  return text.replace(/[,;?]/g, (ch) => PUNCTUATION[ch])
}

function convertProse(text: string, dict: JawiDictionary, options: JawiOptions, tokens: JawiToken[], quote: QuoteState) {
  let last = 0
  const pushText = (between: string) => {
    for (const ch of between) if (APOSTROPHE.test(ch)) quote.open = !quote.open
    tokens.push({ kind: 'text', text: convertPlainText(between) })
  }
  for (const match of text.matchAll(WORD)) {
    if (match.index > last) pushText(text.slice(last, match.index))
    const word = match[0]
    const key = normaliseRumi(word)
    const converted = convertJawiWord(key, dict)
    const keep = converted.origin === 'spelled' && (options.keepUnknown || isAcronym(word))
    tokens.push({
      kind: 'word',
      text: word,
      key,
      options: keep ? [word] : converted.options,
      origin: keep ? 'kept' : converted.origin,
    })
    last = match.index + word.length
    // A closing apostrophe belongs to the word (Dato'), unless it closes a quote that opened earlier.
    // Inside a quote, a title keeps its own apostrophe only if another one is left to close the quote.
    if (APOSTROPHE.test(text[last] ?? '')) {
      const ownInsideQuote = APOSTROPHE_TITLES.has(key) && /['‘’ʼ]/.test(text.slice(last + 1))
      if (!quote.open || ownInsideQuote) last++
    }
  }
  if (last < text.length) pushText(text.slice(last))
}

/** Splits text into words and everything between them, converting both. */
export function convertToJawi(text: string, dict: JawiDictionary, options: JawiOptions = {}): JawiToken[] {
  const tokens: JawiToken[] = []
  const quote: QuoteState = { open: false }
  let last = 0
  for (const match of text.matchAll(ADDRESS)) {
    convertProse(text.slice(last, match.index), dict, options, tokens, quote)
    tokens.push({ kind: 'text', text: match[0] })
    last = match.index + match[0].length
  }
  convertProse(text.slice(last), dict, options, tokens, quote)
  return tokens
}

/** The spelling picked for a word, if any. Own keys only, so the word "constructor" doesn't find Object's. */
export function chosenSpelling(choices: Readonly<Record<string, string>>, key: string): string | undefined {
  return Object.prototype.hasOwnProperty.call(choices, key) ? choices[key] : undefined
}

/** Plain text of a conversion, using the reader's chosen spelling wherever they picked one. */
export function jawiTokensToText(tokens: readonly JawiToken[], choices: Readonly<Record<string, string>> = {}): string {
  return tokens.map((t) => (t.kind === 'text' ? t.text : (chosenSpelling(choices, t.key) ?? t.options[0]))).join('')
}
