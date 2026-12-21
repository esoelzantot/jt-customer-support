/* Arabic text helpers shared by the coverage search, the sheet importer and the dashboard. */

const CHAR_MAP: Record<string, string> = {
  أ: 'ا', إ: 'ا', آ: 'ا', ٱ: 'ا', ة: 'ه', ى: 'ي', ی: 'ي', ئ: 'ي', ؤ: 'و', ک: 'ك', چ: 'ج', پ: 'ب', ڤ: 'ف', گ: 'ك', ہ: 'ه', ھ: 'ه',
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
}

/** Hamza/ta-marbuta/ya forms, Persian letters, Arabic-Indic digits, diacritics, invisible marks, "قريه8" → "قريه 8". */
export function normalize(input: string) {
  return input
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    .replace(/[أإآٱةىیئؤکچپڤگہھ٠-٩]/g, (ch) => CHAR_MAP[ch] ?? ch)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/(\p{L})(\p{N})/gu, '$1 $2')
    .replace(/(\p{N})(\p{L})/gu, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Drop the article and its joined forms: "الكفاح" ≈ "كفاح" ≈ "بالكفاح". */
export function stem(token: string) {
  for (const pre of ['وال', 'بال', 'لل', 'ال']) {
    if (token.startsWith(pre) && token.length - pre.length >= 2) return token.slice(pre.length)
  }
  return token
}

export const isNumber = (s: string) => /^\p{N}+$/u.test(s)
export const hasArabic = (s: string) => /[\u0600-\u06FF]/.test(s)

/* ---------- Spelling distance ---------- */

/** Letters people swap because they sound (or look) alike. */
const ALIKE = ['تطث', 'سصث', 'دضذ', 'زذظض', 'قكج', 'غجخ', 'حهخ', 'اعه', 'ايه', 'وا', 'فق', 'نتب']
const alike = new Set(ALIKE.flatMap((g) => [...g].flatMap((a) => [...g].filter((b) => b !== a).map((b) => a + b))))
const WEAK = new Set(['ا', 'و', 'ي', 'ه', 'ع'])

/**
 * Edit distance where likely Arabic slips cost less than random ones: sound-alike letters 0.4,
 * a missing/extra long vowel 0.5, two neighbouring letters swapped 0.6, anything else 1.
 */
export function spellingDistance(a: string, b: string, max: number) {
  if (a === b) return 0
  if (Math.abs(a.length - b.length) > max * 2) return Infinity
  const gap = (ch: string) => (WEAK.has(ch) ? 0.5 : 1)
  let prev2: number[] = []
  let prev = [0]
  for (let j = 1; j <= b.length; j++) prev[j] = prev[j - 1] + gap(b[j - 1])
  for (let i = 1; i <= a.length; i++) {
    const cur = [prev[0] + gap(a[i - 1])]
    let rowMin = cur[0]
    for (let j = 1; j <= b.length; j++) {
      const x = a[i - 1]
      const y = b[j - 1]
      let v = Math.min(prev[j] + gap(x), cur[j - 1] + gap(y), prev[j - 1] + (x === y ? 0 : alike.has(x + y) ? 0.4 : 1))
      if (i > 1 && j > 1 && x === b[j - 2] && a[i - 2] === y) v = Math.min(v, prev2[j - 2] + 0.6)
      cur[j] = v
      if (v < rowMin) rowMin = v
    }
    if (rowMin > max + 0.6) return Infinity
    prev2 = prev
    prev = cur
  }
  const d = prev[b.length]
  return d <= max ? d : Infinity
}

/** How much slack a word of this length gets: short names differ by one letter all the time. */
export const slack = (len: number) => (len <= 2 ? 0 : len === 3 ? 0.4 : len <= 5 ? 1 : len <= 7 ? 1.2 : len <= 10 ? 1.5 : 2)

/* ---------- Typed in Latin letters ---------- */

const KEYS: Record<string, string> = {
  q: 'ض', w: 'ص', e: 'ث', r: 'ق', t: 'ف', y: 'غ', u: 'ع', i: 'ه', o: 'خ', p: 'ح', '[': 'ج', ']': 'د',
  a: 'ش', s: 'س', d: 'ي', f: 'ب', g: 'ل', h: 'ا', j: 'ت', k: 'ن', l: 'م', ';': 'ك', "'": 'ط',
  z: 'ئ', x: 'ء', c: 'ؤ', v: 'ر', b: 'لا', n: 'ى', m: 'ة', ',': 'و', '.': 'ز', '/': 'ظ', '`': 'ذ',
}
/** Forgot to switch the keyboard: "j,a;d" → "توشكي" (standard Arabic 101 layout). */
export const fromEnglishKeyboard = (s: string) => [...s.toLowerCase()].map((c) => KEYS[c] ?? c).join('')

const AR_SOUND: Record<string, string> = {
  ب: 'b', ت: 't', ث: 't', ج: 'g', ح: 'h', خ: 'x', د: 'd', ذ: 'z', ر: 'r', ز: 'z', س: 's', ش: 'c', ص: 's', ض: 'd', ط: 't', ظ: 'z',
  غ: 'j', ف: 'f', ق: 'k', ك: 'k', ل: 'l', م: 'm', ن: 'n', ه: 'h', و: 'u', ي: 'i', ا: '', ع: '', ء: '',
}
const tidySound = (s: string) => s.replace(/(.)\1+/g, '$1').replace(/[hi]$/, '')
/** Rough pronunciation key, comparable between Arabic and Latin spellings ("توشكي" ~ "Toshka"). */
export const soundOfArabic = (s: string) => normalize(s).split(' ').map((w) => tidySound([...stem(w)].map((c) => AR_SOUND[c] ?? c).join(''))).filter(Boolean).join(' ')
export const soundOfLatin = (s: string) =>
  s
    .toLowerCase()
    .replace(/\b(el|al|es|as|ez|az|en|an|er|ar|ed|ad|et|at|esh|ash)[\s-]+/g, '')
    .split(/[^a-z0-9]+/)
    .map((w) => tidySound(w.replace(/sh|ch/g, 'C').replace(/kh/g, 'X').replace(/gh/g, 'J').replace(/th/g, 't').replace(/ph/g, 'f').replace(/ou|oo/g, 'u').replace(/ee|ei|ai|ay/g, 'i').replace(/[cq]/g, 'k').replace(/j/g, 'g').replace(/v/g, 'f').replace(/p/g, 'b').replace(/[ow]/g, 'u').replace(/y/g, 'i').replace(/[ae']/g, '').toLowerCase()))
    .filter(Boolean)
    .join(' ')
