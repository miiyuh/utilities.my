/// <reference types="bun" />
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'bun:test'
import { chosenSpelling, convertJawiWord, convertToJawi, deriveJawi, jawiTokensToText, normaliseRumi, parseJawiDictionary, spellJawi, type JawiWord } from './jawi'

const dict = parseJawiDictionary(readFileSync(join(import.meta.dirname, '..', '..', 'public', 'data', 'rumi-jawi.txt'), 'utf8'))
const jawi = (text: string) => jawiTokensToText(convertToJawi(text, dict))
const word = (text: string) => convertToJawi(text, dict).find((t): t is JawiWord => t.kind === 'word')!
const without = (hidden: string) => {
  const copy = new Map(dict)
  copy.delete(hidden)
  return copy
}

describe('dictionary spellings', () => {
  // Each checked against PRPM (prpm.dbp.gov.my) or en.wiktionary.
  const CHECKED: [string, string][] = [
    ['makan', 'ماکن'], ['besar', 'بسر'], ['kerana', 'کران'], ['belajar', 'بلاجر'], ['indah', 'اينده'], ['tulisan', 'توليسن'],
    ['seri', 'سري'], ['seperti', 'سڤرتي'], ['khabar', 'خبر'], ['masjid', 'مسجد'], ['solat', 'صلاة'], ['kuih', 'کوءيه'],
    ['ahad', 'احد'], ['jumaat', 'جمعة'], ['ramadan', 'رمضان'], ['haji', 'حاج'], ['eh', 'إيه'], ['islam', 'إسلام'],
    ['perak', 'ڤيرق'], ['pahang', 'ڤاهڠ'], ['kedah', 'کده'], ['melaka', 'ملاک'], ['selangor', 'سلاڠور'], ['malaysia', 'مليسيا'],
    ['merah', 'ميره'], ['masih', 'ماسيه'], ['kaya', 'کاي'], ['kena', 'کنا'], ['sepak', 'سيڤق'], ['alhamdulillah', 'الحمدلله'],
  ]
  test.each(CHECKED)('%s → %s', (rumi, expected) => {
    expect(jawi(rumi)).toBe(expected)
  })

  test('words with more than one spelling offer them all, most likely first', () => {
    expect(word('dan').options).toEqual(['دان', 'دن'])
    expect(word('merah').options).toEqual(['ميره', 'مره'])
  })

  test('source errors stay fixed', () => {
    expect(jawi('memberi')).toBe('ممبري') // was ممڤري
    expect(jawi('alfa')).toBe('الفا') // was الفالفا
    expect(word('segak').options).not.toContain('سکق')
    expect([...dict.values()].flat().join('')).not.toMatch(/[ك‌]/) // Arabic kaf, stray joiners
  })

  test('removed bad entries are derived from their roots instead', () => {
    expect(word('memarahi').origin).toBe('derived')
    expect(jawi('memarahi')).toBe('ممارهي') // was ممڤرهي
    expect(jawi('kebalikan')).toBe('کباليقن') // was کباليقکن
  })

  test('a final alif comes back before a suffix, and the older spelling stays available', () => {
    expect(word('katanya').options).toEqual(['کاتاڽ', 'کاتڽ'])
    expect(jawi('hanya')).toBe('هاڽ')
    expect(jawi('nyanya')).toBe('ڽڽ') // not nya + nya
  })

  test('reduplication: ٢ for a bare root, written out with an affix', () => {
    expect(jawi('buku-buku')).toBe('بوکو٢')
    expect(jawi('berkongsi-kongsi')).toBe('برکوڠسي-کوڠسي')
    expect(jawi('undang-undangnya')).toBe('اوندڠ-اوندڠڽ')
    expect(jawi('ada-adanya')).toBe('اد-اداڽ')
  })
})

describe('hyphenated words the dictionary lacks', () => {
  test('keep the spelling choices of their parts and are marked as built from parts', () => {
    expect(word('merah-biru').origin).toBe('derived')
    expect(word('merah-biru').options).toEqual(['ميره-بيرو', 'مره-بيرو'])
  })

  test('a word repeated whole takes ٢, affixes or not, as the word list has it', () => {
    expect(jawi('cadangan-cadangan')).toBe('چادڠن٢') // listed
    expect(jawi('penghantaran-penghantaran')).toBe(jawi('penghantaran') + '٢') // not listed
  })

  test("a long chain can't multiply its choices without end", () => {
    expect(word(Array(30).fill('merah').join('-') + '-biru').options.length).toBeLessThanOrEqual(12)
  })
})

describe('words built from affixes', () => {
  // Hide the word, so the expected answer has to come from the rules. All are published spellings.
  const PUBLISHED: [string, string][] = [
    ['diambil', 'دأمبيل'], ['seorang', 'سأورڠ'], ['diajar', 'دأجر'], ['terambil', 'ترامبيل'], ['berjalan', 'برجالن'],
    ['memakai', 'مماکاي'], ['memukul', 'مموکول'], ['menulis', 'منوليس'], ['menyapu', 'مڽاڤو'], ['mengira', 'مڠيرا'],
    ['mengikut', 'مڠيکوت'], ['mengajar', 'مڠاجر'], ['mengambil', 'مڠمبيل'], ['membeli', 'ممبلي'], ['menari', 'مناري'],
    ['pemakai', 'ڤماکاي'], ['penulis', 'ڤنوليس'], ['pengajar', 'ڤڠاجر'],
    ['ajaran', 'اجرن'], ['makanan', 'ماکنن'], ['bacaan', 'باچاءن'], ['bahagian', 'بهاݢين'], ['sapuan', 'ساڤوان'],
    ['katakan', 'کاتاکن'], ['menyalai', 'مڽالاءي'], ['keadaan', 'کأداءن'], ['perkataan', 'ڤرکاتاءن'],
  ]
  test.each(PUBLISHED)('%s → %s', (rumi, expected) => {
    expect(deriveJawi(rumi, without(rumi))).toBe(expected)
  })

  test('words missing from the dictionary', () => {
    expect(word('bukuku').origin).toBe('derived')
    expect(jawi('bukuku')).toBe('بوکوکو')
    expect(jawi('disantuni')).toBe('دسنتوني')
    expect(jawi('layani')).toBe('لايني')
  })

  test('accuracy holds across the whole dictionary', () => {
    // Every plain word, hidden in turn. 94.5% when last measured; a big drop means a rule broke.
    const words = [...dict.keys()].filter((w) => /^[a-z]+$/.test(w))
    const shared = new Map(dict)
    let tried = 0
    let right = 0
    for (const w of words) {
      const spellings = shared.get(w)!
      shared.delete(w)
      const derived = deriveJawi(w, shared)
      shared.set(w, spellings)
      if (derived) {
        tried++
        if (spellings.includes(derived)) right++
      }
    }
    expect(tried).toBeGreaterThan(30_000)
    expect(right / tried).toBeGreaterThan(0.93)
  }, 60_000)
})

describe('spelling rules for unknown words', () => {
  const RULES: [string, string][] = [
    ['kuala', 'کوالا'], ['lain', 'لاءين'], ['pakai', 'ڤاکاي'], ['pulau', 'ڤولاو'], ['sosial', 'سوسيال'],
    ['kata', 'کات'], ['bela', 'بلا'], ['hamba', 'همبا'], ['tiga', 'تيݢ'], ['kerajaan', 'کراجاءن'],
  ]
  test.each(RULES)('%s → %s', (rumi, expected) => {
    expect(spellJawi(rumi)).toBe(expected)
  })

  test('a word nothing else knows is marked as a guess', () => {
    expect(word('Xyzzo').origin).toBe('spelled')
  })
})

describe('text handling', () => {
  test('keeps layout and converts punctuation', () => {
    expect(jawi('apa, siapa?\n\nyang;')).toBe('اڤ، سياڤا؟\n\nيڠ؛')
  })

  test('leaves digits, symbols and existing Jawi alone', () => {
    expect(jawi('anak 3 (ماکن) 50%')).toBe('انق 3 (ماکن) 50%')
  })

  test('capitals, accents and curly quotes reach the same entry', () => {
    expect(jawi('MAKAN')).toBe('ماکن')
    expect(jawi('Méja')).toBe(jawi('meja'))
    expect(jawi('Me\u0301ja')).toBe(jawi('meja')) // the accent as a separate mark
    expect(normaliseRumi('Qur’an')).toBe("qur'an")
  })

  test('chat-style repetition counts as a repeated word', () => {
    expect(jawi('anak2')).toBe('انق٢')
    expect(convertJawiWord('budak2', dict).options[0]).toBe(jawi('budak') + '٢')
  })

  test('a digit inside a word is not reduplication', () => {
    const tokens = convertToJawi('a2b', dict)
    expect(jawiTokensToText(tokens)).toBe('a2b')
  })

  test('web and email addresses stay as written, punctuation around them still converts', () => {
    expect(jawi('makan, www.utilities.my dan a@b.co?')).toBe('ماکن، www.utilities.my دان a@b.co؟')
    expect(jawi('https://utilities.my/jawi-translator')).toBe('https://utilities.my/jawi-translator')
  })

  test('unknown acronyms stay in Rumi, known words in capitals still convert', () => {
    expect(jawi('KL')).toBe('KL')
    expect(word('KL').origin).toBe('kept')
    expect(jawi('SELAMAT PAGI')).toBe(jawi('selamat pagi'))
  })

  test("a closing apostrophe belongs to the word, unless it's closing a quote", () => {
    expect(jawi("Dato' Ahmad")).toBe('داتوء احمد')
    expect(jawi('Dato’ Ahmad')).toBe('داتوء احمد')
    expect(jawi("'makan'")).toBe("'ماکن'")
    expect(jawi("'selamat pagi'")).toBe(`'${jawi('selamat pagi')}'`)
    expect(jawi('‘selamat pagi’ dan ‘makan’')).toBe(`‘${jawi('selamat pagi')}’ دان ‘ماکن’`)
    expect(jawi("'Dato' Ahmad makan'")).toBe("'داتوء احمد ماکن'")
    expect(jawi("'makan di www.utilities.my pagi'")).toBe(`'${jawi('makan di')} www.utilities.my ${jawi('pagi')}'`)
  })

  test('an empty string gives nothing', () => {
    expect(convertToJawi('', dict)).toEqual([])
  })

  test('keepUnknown leaves only guesses in Rumi', () => {
    const tokens = convertToJawi('makan Xyzzo bukuku', dict, { keepUnknown: true })
    expect(jawiTokensToText(tokens)).toBe('ماکن Xyzzo بوکوکو')
  })

  test('a chosen spelling replaces every appearance of the word', () => {
    const tokens = convertToJawi('merah dan merah', dict)
    expect(jawiTokensToText(tokens, { merah: 'مره' })).toBe('مره دان مره')
  })

  test("a word named like a built-in object property isn't mistaken for a choice", () => {
    expect(chosenSpelling({}, 'constructor')).toBeUndefined()
    expect(jawi('constructor')).toBe(word('constructor').options[0])
  })
})
