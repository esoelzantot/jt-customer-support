/** Readable names for the sheet's branch codes (column B), and the governorate each one covers. */
const BRANCHES: Record<string, [name: string, governorate: string]> = {
  'AL-ABIS DC': ['مركز توزيع أبيس', 'الإسكندرية'],
  'AL-Agamy BR': ['فرع العجمي', 'الإسكندرية'],
  'AL-Matrouh BR': ['فرع مطروح', 'مطروح'],
  'AS-Aswan DC': ['مركز توزيع أسوان', 'أسوان'],
  'AS-Asyut DC': ['مركز توزيع أسيوط', 'أسيوط'],
  'AS-Kharga BR': ['فرع الخارجة', 'الوادي الجديد'],
  'AS-Qena DC': ['مركز توزيع قنا', 'قنا'],
  'AS-Red Sea BR': ['فرع البحر الأحمر', 'البحر الأحمر'],
  'AS-Sohag DC': ['مركز توزيع سوهاج', 'سوهاج'],
  'AS-luxor DC': ['مركز توزيع الأقصر', 'الأقصر'],
  'BE-Abu Elmatamier BR': ['فرع أبو المطامير', 'البحيرة'],
  'BE-Etay Elbaroud BR': ['فرع إيتاي البارود', 'البحيرة'],
  'BE-Kafr Al-Sheikh DC': ['مركز توزيع كفر الشيخ', 'كفر الشيخ'],
  'BS-Beni Suef DC': ['مركز توزيع بني سويف', 'بني سويف'],
  'BS-Faiyum DC': ['مركز توزيع الفيوم', 'الفيوم'],
  'BS-Minya DC': ['مركز توزيع المنيا', 'المنيا'],
  'CA AL Maadi BR': ['فرع المعادي', 'القاهرة'],
  'CA-Badr BR': ['فرع بدر', 'القاهرة'],
  'CA-Moassa BR': ['فرع المؤسسة', 'القاهرة'],
  'CA-Salam BR': ['فرع السلام', 'القاهرة'],
  'GI-EL Ayat BR': ['فرع العياط', 'الجيزة'],
  'GI-El-sheikh Zaid BR': ['فرع الشيخ زايد', 'الجيزة'],
  'GI-Imbaba BR': ['فرع إمبابة', 'الجيزة'],
  'GI-Obour BR': ['فرع العبور', 'القليوبية'],
  'GI-Qalyup BR': ['فرع قليوب', 'القليوبية'],
  'GI-Tokh BR': ['فرع طوخ', 'القليوبية'],
  'IS-El Tor BR': ['فرع الطور', 'جنوب سيناء'],
  'IS-Ismailia DC': ['مركز توزيع الإسماعيلية', 'الإسماعيلية'],
  'IS-Port Said BR': ['فرع بورسعيد', 'بورسعيد'],
  'IS-Suez DC': ['مركز توزيع السويس', 'السويس'],
  'MA-Damietta BR': ['فرع دمياط', 'دمياط'],
  'MA-Minet elnasr BR': ['فرع منية النصر', 'الدقهلية'],
  'SH-Fakous BR': ['فرع فاقوس', 'الشرقية'],
  'TA-Sadate BR': ['فرع السادات', 'المنوفية'],
  'kom ombo BR': ['فرع كوم أمبو', 'أسوان'],
}

const AGENCIES: Record<string, string> = {
  cairo: 'ريجن القاهرة',
  giza: 'ريجن الجيزة',
  west: 'ريجن الغرب',
  east: 'ريجن الشرق',
  asyut: 'ريجن الصعيد (أسيوط)',
}

export const AGENCY_KEYS = Object.keys(AGENCIES)
export const KNOWN_BRANCHES = Object.keys(BRANCHES)

export const branchName = (code: string) => BRANCHES[code]?.[0] ?? (code || 'فرع غير محدد في الشيت')
/** null for a branch that appeared in a newer sheet and has no Arabic name here yet. */
export const branchGovernorate = (code: string) => BRANCHES[code]?.[1] ?? null
export const isKnownBranch = (code: string) => code in BRANCHES
export const agencyName = (key: string) => AGENCIES[key] ?? key

const looseKey = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
const byLooseKey = new Map(KNOWN_BRANCHES.map((c) => [looseKey(c), c]))
/** "IS Port Said BR" / "is-port said br" → "IS-Port Said BR"; unknown codes are kept as typed. */
export const canonicalBranch = (code: string) => byLooseKey.get(looseKey(code)) ?? code.replace(/\s+/g, ' ').trim()

/** "Cairo RG" → "cairo"; unknown regions are kept as typed. */
export function canonicalAgency(name: string) {
  const k = name.replace(/\s*RG\s*$/i, '').trim().toLowerCase()
  return k in AGENCIES ? k : name.trim()
}
