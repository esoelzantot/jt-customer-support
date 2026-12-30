/** Arabic names for the sheet's branch codes, the governorate each is in, and other names people use for it. */
const NAMES: Record<string, [name: string, governorate: string, also?: string]> = {
  'AS-Kom ombo BR': ['كوم أمبو', 'أسوان'],
  'AS-Aswan DC': ['أسوان', 'أسوان'],
  'AS-Luxor BR': ['الأقصر', 'الأقصر'],
  'AS-Qena DC': ['قنا', 'قنا'],
  'AS-Red Sea BR': ['البحر الأحمر', 'البحر الأحمر', 'الغردقة|Hurghada'],
  'AS-Kharga BR': ['الخارجة', 'الوادي الجديد'],
  'AS-Sohag DC': ['سوهاج', 'سوهاج'],
  'AS-Asyut DC': ['أسيوط', 'أسيوط', 'Assiut'],
  'BS-Beni Suef DC': ['بني سويف', 'بني سويف'],
  'BS-Minya DC': ['المنيا', 'المنيا'],
  'BS-Faiyum DC': ['الفيوم', 'الفيوم', 'Fayoum'],
  'AL-ABIS BR': ['أبيس', 'الإسكندرية'],
  'AL-Agamy BR': ['العجمي', 'الإسكندرية'],
  'AL-Mandara BR': ['المندرة', 'الإسكندرية'],
  'AL-Siouf BR': ['السيوف', 'الإسكندرية'],
  'AL-NEW MATROUH BR': ['مطروح الجديد', 'مطروح', 'مرسى مطروح'],
  'BE-Abu Elmatamier BR': ['أبو المطامير', 'البحيرة'],
  'BE-Damanhur DC': ['دمنهور', 'البحيرة'],
  'BE-Desouk BR': ['دسوق', 'كفر الشيخ'],
  'BE-Etay Elbaroud BR': ['إيتاي البارود', 'البحيرة'],
  'BE-Kafr Al-Sheikh DC': ['كفر الشيخ', 'كفر الشيخ'],
  'BE-Kafr Eldwar BR': ['كفر الدوار', 'البحيرة'],
  'IS-El Tor BR': ['الطور', 'جنوب سيناء', 'شرم الشيخ|Sharm'],
  'IS-Ismailia DC': ['الإسماعيلية', 'الإسماعيلية'],
  'IS-Port Said BR': ['بورسعيد', 'بورسعيد'],
  'IS-Suez DC': ['السويس', 'السويس'],
  'SH-10th ofRamadan BR': ['العاشر من رمضان', 'الشرقية'],
  'SH-Fakous BR': ['فاقوس', 'الشرقية'],
  'SH-Hay El Zohor BR': ['حي الزهور', 'الشرقية'],
  'SH-Menya EL Qamh BR': ['منيا القمح', 'الشرقية'],
  'SH-Zagazig DC': ['الزقازيق', 'الشرقية'],
  'MA-Mansoura DC': ['المنصورة', 'الدقهلية'],
  'MA-Saad zaghloul BR': ['سعد زغلول', 'الدقهلية'],
  'MA-Minet elnasr BR': ['منية النصر', 'الدقهلية', 'ميت النصر'],
  'MA-Talkha BR': ['طلخا', 'الدقهلية'],
  'MA-Mit ghamr BR': ['ميت غمر', 'الدقهلية'],
  'MA-Senbellawein BR': ['السنبلاوين', 'الدقهلية'],
  'MA-Damietta BR': ['دمياط', 'دمياط'],
  'TA-Quweisna BR': ['قويسنا', 'المنوفية'],
  'TA-Shebeen El-Kom DC': ['شبين الكوم', 'المنوفية'],
  'TA-Tanta DC': ['طنطا', 'الغربية'],
  'TA-Sadate BR': ['السادات', 'المنوفية', 'مدينة السادات'],
  'TA-Mahallah BR': ['المحلة', 'الغربية', 'المحلة الكبرى'],
  'CA-Heliopolis BR': ['مصر الجديدة', 'القاهرة', 'هليوبوليس'],
  'CA-New Cairo BR': ['القاهرة الجديدة', 'القاهرة', 'التجمع الأول'],
  'CA-Tagamoa BR': ['التجمع', 'القاهرة'],
  'CA-Nasr city BR': ['مدينة نصر', 'القاهرة'],
  'CA- Zakr BR': ['ذاكر حسين', 'القاهرة'],
  'CA-AL Maadi BR': ['المعادي', 'القاهرة'],
  'CA-Old cairo BR': ['مصر القديمة', 'القاهرة', 'المقطم'],
  'CA-Shorouk BR': ['الشروق', 'القاهرة'],
  'CA-Badr BR': ['بدر', 'القاهرة', 'مدينة بدر'],
  'CA-Salam BR': ['السلام', 'القاهرة', 'النهضة'],
  'GI-Qalyup BR': ['قليوب', 'القليوبية'],
  'GI-Tokh BR': ['طوخ', 'القليوبية'],
  'GI-Obour BR': ['العبور', 'القليوبية'],
  'GI-Shubra Khaymah BR': ['شبرا الخيمة', 'القليوبية', 'الخصوص'],
  'GI-Benha BR': ['بنها', 'القليوبية'],
  'CA-Moassa BR': ['المؤسسة', 'القاهرة'],
  'CA-Abaasia BR': ['العباسية', 'القاهرة'],
  'CA-elbasateen DC': ['البساتين', 'القاهرة'],
  'CA-Helwan BR': ['حلوان', 'القاهرة'],
  'CA-Maasra BR': ['المعصرة', 'القاهرة'],
  'GI-Mohandessen BR': ['المهندسين', 'الجيزة'],
  'CA-Al Zaytoun BR': ['الزيتون', 'القاهرة'],
  'GI-Imbaba BR': ['إمبابة', 'الجيزة'],
  'GI-Tanash BR': ['طناش', 'الجيزة'],
  'GI-EL Ayat BR': ['العياط', 'الجيزة'],
  'GI-Haram BR': ['الهرم', 'الجيزة'],
  'GI-NEW FAISAL BR': ['فيصل الجديد', 'الجيزة'],
  'GI-El-sheikh Zaid BR': ['الشيخ زايد', 'الجيزة'],
  'GI-October BR': ['أكتوبر', 'الجيزة', '6 أكتوبر|السادس من أكتوبر'],
  'GI-OctoberGardens BR': ['حدائق أكتوبر', 'الجيزة'],
  'GI-Pyramids Gardens': ['حدائق الأهرام', 'الجيزة'],
  'Drop points': ['إدارة نقاط الاستلام', 'إدارات', 'Drop point project'],
  HUB: ['مركز الفرز الرئيسي', 'إدارات', 'هاب|HUB center operation'],
}

const loose = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
const byLoose = new Map(Object.entries(NAMES).map(([code, v]) => [loose(code), v]))
const entry = (code: string) => byLoose.get(loose(code))

/** "AS-Kom ombo BR" → { zone: "AS", place: "Kom ombo", type: "BR" } */
export function splitCode(code: string) {
  const m = code.match(/^([A-Za-z]{2})\s*-\s*(.+?)(?:\s+(BR|DC))?$/i)
  return m ? { zone: m[1].toUpperCase(), place: m[2].trim(), type: (m[3]?.toUpperCase() ?? 'BR') as 'BR' | 'DC' } : { zone: '', place: code, type: null }
}

/** The same branch in two sheets, whatever the spacing, case or BR/DC ending ("AL-ABIS DC" = "AL-ABIS BR"). */
export function branchKey(code: string) {
  const { zone, place } = splitCode(code)
  return loose(`${zone} ${place}`)
}

export const isNamed = (code: string) => entry(code) !== undefined
export const arabicName = (code: string) => entry(code)?.[0] ?? splitCode(code).place
/** null for a branch that appeared in a newer sheet and isn't listed here yet. */
export const governorateOf = (code: string) => entry(code)?.[1] ?? null
export const otherNames = (code: string) => entry(code)?.[2]?.split('|') ?? []
