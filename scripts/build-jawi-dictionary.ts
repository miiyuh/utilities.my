// Builds public/data/rumi-jawi.txt, the Jawi Translator's dictionary, from the
// Rumi-Jawi word list (https://github.com/goodmami/rumi-jawi) plus the corrections
// below. The list was compiled and expanded by Mohd Zamri Murah, with corrections
// by Michael Wayne Goodman and Faizah Binte Zakaria. The output is committed, so
// this only needs to run when the list or the corrections change:
//
//   bun run scripts/build-jawi-dictionary.ts
//
// Output format: `rumi<TAB>jawi[<TAB>other spelling...]`, most likely spelling
// first. "Checked" below means against PRPM, Dewan Bahasa dan Pustaka's online
// dictionary (https://prpm.dbp.gov.my), or en.wiktionary where PRPM shows no
// Jawi for the word. Each line is a real, reviewed error, not a style choice.

import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** Pinned so a rebuild can't silently change the data. */
const SOURCE_COMMIT = 'fe75ae7c38b4c232dd24dcb2152b7460fedc5740'
const SOURCE_URL = `https://raw.githubusercontent.com/goodmami/rumi-jawi/${SOURCE_COMMIT}/rumi-jawi.tsv`
const OUTPUT = join(import.meta.dirname, '..', 'public', 'data', 'rumi-jawi.txt')

/** Entries that are simply wrong. Removing them lets the Translator derive the word from its root. */
const REMOVE = new Set([
  // -an words given the spelling of -kan (see goodmami/rumi-jawi#7).
  'gilapan', 'kelabakan', 'mempercekcokan', 'memutlakan',
  'mengintelektualan', 'menjahilan', 'peliukan', 'perpuakan', 'terutusan', 'ditubrukan',
  // A letter of the root is missing.
  'disimpirkan', 'menyimpirkan', 'sekujut',
])

/** One bad spelling among otherwise good ones for the word. */
const REMOVE_SPELLING: Record<string, string> = {
  segak: 'سکق', // g written as k
  sawab: 'واب', // first letter lost
}

/** Replacements, some for spellings the list has wrong and some it lacks entirely. */
const REPLACE: Record<string, string> = {
  alfa: 'الفا', // goodmami/rumi-jawi#10
  guru: 'ݢورو', // checked; the list has a stray ر
  'guru-guru': 'ݢورو٢',
  eh: 'إيه', // checked; the list lost the first letter of these
  'e-mel': 'اي-ميل',
  'e-dagang': 'اي-داݢڠ',
  kebalikan: 'کباليقن', // the list has the spelling of -kan, and bali + kan would otherwise win
  kebalikannya: 'کباليقنڽ',
  alhamdulillah: 'الحمدلله', // checked
  taqwanya: 'تقواڽ', // goodmami/rumi-jawi#9: alif maqsurah becomes alif before a suffix
  khunsanya: 'خنثاڽ', // same
}

/**
 * Which spelling to show first when a word has several. PRPM's first, then
 * Wiktionary's. Words not listed keep the source's order, and the page offers
 * the others either way.
 */
const PREFERRED: Record<string, string> = {
  ahad: 'احد', ali: 'علي', alim: 'عاليم', ardi: 'ارض', aria: 'اراي', asah: 'اسه', bayan: 'باين', beca: 'بيچا',
  belek: 'بيليق', bengkok: 'بيڠکوق', berak: 'بيرق', bererot: 'بريروت', berubah: 'براوبه', haji: 'حاج',
  lebar: 'ليبر', lejar: 'ليجر', masakan: 'ماسقن', mental: 'مينتل', merah: 'ميره', merelai: 'مريلاءي', nek: 'نيق',
  pelekat: 'ڤلکت', petak: 'ڤيتق', reda: 'رضا', redang: 'ريدڠ', saraf: 'سارف', selak: 'سيلق', semak: 'سيمق',
  sepak: 'سيڤق', terberak: 'تربيرق',
}

/** Common words the list doesn't have. Places and terms checked; names are the standard Arabic spellings. */
const ADD: Record<string, string> = {
  // States, territories and cities
  selangor: 'سلاڠور', kelantan: 'کلنتن', terengganu: 'ترڠݢانو', perlis: 'ڤرليس', sarawak: 'سراوق',
  putrajaya: 'ڤوتراجاي', labuan: 'لابوان', ipoh: 'اڤوه', kuching: 'کوچيڠ', kuantan: 'کوانتن', seremban: 'سرمبن',
  singapura: 'سيڠاڤورا', brunei: 'بروني', indonesia: 'ايندونيسيا',
  // Names
  muhammad: 'محمد', mohammad: 'محمد', mohamad: 'محمد', mohamed: 'محمد', ahmad: 'احمد', ali: 'علي', abdullah: 'عبدالله',
  ibrahim: 'ابراهيم', ismail: 'اسماعيل', yusuf: 'يوسف', hassan: 'حسن', hussein: 'حسين', khadijah: 'خديجه',
  siti: 'سيتي', nur: 'نور',
  // Titles
  dato: 'داتوء', // the title takes hamzah; datuk the relative is داتوق
  // Common alternative Rumi spellings
  ramadhan: 'رمضان', ramadan: 'رمضان', assalamualaikum: 'السلامعليکم',
}

const JAWI_TIDY: [RegExp, string][] = [
  [/ك/g, 'ک'], // Arabic kaf → Jawi kaf
  [/‌/g, ''], // zero-width non-joiners that change nothing (goodmami/rumi-jawi#7)
]

const tidyJawi = (jawi: string) => JAWI_TIDY.reduce((text, [from, to]) => text.replace(from, to), jawi).trim()
const tidyRumi = (rumi: string) => rumi.toLowerCase().replace(/[‘’]/g, "'").normalize('NFD').replace(/\p{M}/gu, '')

function repairSpelling(rumi: string, jawi: string): string | null {
  // memb- written as memp- (goodmami/rumi-jawi#6): memberi ممڤري should be ممبري.
  if (rumi.startsWith('memb') && jawi.startsWith('ممڤ')) return 'ممب' + jawi.slice(3)
  // An automated step read mem- on p, r and t roots as memper-: memarahi ممڤرهي. Nothing here can be
  // repaired letter by letter, so these go, and the Translator derives the word from its root.
  if (rumi.startsWith('mem') && !rumi.startsWith('memp') && jawi.startsWith('ممڤر')) return null
  return jawi
}

const SUFFIX_SPELLING: Record<string, string> = { nya: 'ڽ', ku: 'کو', mu: 'مو', lah: 'له', kah: 'که', kan: 'کن' }
const NOT_SUFFIXED = new Set(['nyanya', 'menyanya', 'kenyanya']) // nyanyi's forms, not "nya" + "nya"

/**
 * Kata کات has no written final alif, but it's restored before a suffix:
 * katanya کاتاڽ, as in the 1986 spelling guide. The list mostly does this, but
 * not everywhere. The older spelling stays as an option because it's still seen.
 */
function restoreAlif(rumi: string, jawi: string, dict: Map<string, string[]>): string | null {
  if (NOT_SUFFIXED.has(rumi)) return null
  for (const [suffix, spelling] of Object.entries(SUFFIX_SPELLING)) {
    if (!rumi.endsWith(suffix) || !jawi.endsWith(spelling)) continue
    const stem = rumi.slice(0, -suffix.length)
    if (stem.length < 3 || !stem.endsWith('a')) continue
    const written = jawi.slice(0, -spelling.length)
    if (/[اءى٢]$/.test(written)) continue
    if (dict.get(stem)?.includes(written)) return written + 'ا' + spelling
  }
  return null
}

/**
 * A bare repeated root takes ٢ (buku-buku بوکو٢). With an affix the repeat is
 * better written out (berkongsi-kongsi برکوڠسي-کوڠسي), and the ٢ form stays as an option.
 */
function writeOutRepeat(rumi: string, jawi: string, dict: Map<string, string[]>): string | null {
  if (!jawi.includes('٢')) return null
  const parts = rumi.split('-')
  if (parts.length !== 2 || parts[0] === parts[1]) return null
  const [left, right] = parts.map((part) => dict.get(part)?.[0])
  return left && right ? `${left}-${right}` : null
}

async function main() {
  const response = await fetch(SOURCE_URL)
  if (!response.ok) throw new Error(`Couldn't fetch the word list: HTTP ${response.status}`)
  const lines = (await response.text()).split('\n').slice(1)

  const dict = new Map<string, string[]>()
  const counts = { source: 0, multiWord: 0, removed: 0, repaired: 0, alif: 0, repeat: 0 }

  for (const line of lines) {
    const [rawRumi, rawJawi] = line.trimEnd().split('\t')
    if (!rawRumi || !rawJawi) continue
    counts.source++
    if (rawRumi.includes(' ')) {
      counts.multiWord++ // the page looks words up one at a time, so these could never match
      continue
    }
    const rumi = tidyRumi(rawRumi)
    if (REMOVE.has(rumi)) {
      counts.removed++
      continue
    }
    const tidied = tidyJawi(rawJawi)
    if (REMOVE_SPELLING[rumi] === tidied) continue
    const jawi = repairSpelling(rumi, tidied)
    if (jawi === null) {
      counts.removed++
      continue
    }
    if (jawi !== tidied) counts.repaired++
    const spellings = dict.get(rumi) ?? []
    if (!spellings.includes(jawi)) spellings.push(jawi)
    dict.set(rumi, spellings)
  }

  for (const [rumi, jawi] of Object.entries(REPLACE)) dict.set(rumi, [jawi])
  for (const [rumi, jawi] of Object.entries(ADD)) {
    if (!dict.get(rumi)?.includes(jawi)) dict.set(rumi, [jawi, ...(dict.get(rumi) ?? [])])
  }
  for (const [rumi, jawi] of Object.entries(PREFERRED)) {
    const spellings = dict.get(rumi) ?? []
    dict.set(rumi, [jawi, ...spellings.filter((s) => s !== jawi)])
  }

  // These read other entries. Alif comes first so written-out repeats pick up the corrected word
  // (ada-adanya اد-اداڽ), and each pass reads a snapshot so its order through the list can't matter.
  const prefer = (updates: [string, string][]) => {
    for (const [rumi, jawi] of updates) {
      dict.set(rumi, [jawi, ...(dict.get(rumi) ?? []).filter((s) => s !== jawi)])
    }
    return updates.length
  }
  const pass = (rewrite: (rumi: string, jawi: string, dict: Map<string, string[]>) => string | null) => {
    const updates: [string, string][] = []
    for (const [rumi, spellings] of dict) {
      const jawi = rewrite(rumi, spellings[0], dict)
      if (jawi) updates.push([rumi, jawi])
    }
    return prefer(updates)
  }
  counts.alif = pass(restoreAlif)
  counts.repeat = pass(writeOutRepeat)

  const output = [...dict]
    .toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([rumi, spellings]) => [rumi, ...spellings].join('\t'))
    .join('\n')
  writeFileSync(OUTPUT, output + '\n')
  console.log({ ...counts, words: dict.size, ambiguous: [...dict.values()].filter((s) => s.length > 1).length, bytes: output.length })
}

await main()
