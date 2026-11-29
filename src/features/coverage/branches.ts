import type { AgencyKey } from './remoteAreas.ts'

/** Readable names for the sheet's branch codes (column B). The code is always shown next to it. */
export const BRANCH_NAMES: Record<string, string> = {
  'AL-Agamy BR': 'فرع العجمي',
  'AL-Matrouh BR': 'فرع مطروح',
  'AS-Aswan DC': 'مركز توزيع أسوان',
  'AS-Asyut DC': 'مركز توزيع أسيوط',
  'AS-Kharga BR': 'فرع الخارجة',
  'AS-Qena DC': 'مركز توزيع قنا',
  'AS-Red Sea BR': 'فرع البحر الأحمر',
  'AS-Sohag DC': 'مركز توزيع سوهاج',
  'AS-luxor DC': 'مركز توزيع الأقصر',
  'BE-Abu Elmatamier BR': 'فرع أبو المطامير',
  'BE-Etay Elbaroud BR': 'فرع إيتاي البارود',
  'BE-Kafr Al-Sheikh DC': 'مركز توزيع كفر الشيخ',
  'BS-Beni Suef DC': 'مركز توزيع بني سويف',
  'BS-Faiyum DC': 'مركز توزيع الفيوم',
  'BS-Minya DC': 'مركز توزيع المنيا',
  'CA-Badr BR': 'فرع بدر',
  'CA-Moassa BR': 'فرع المؤسسة',
  'GI-Obour BR': 'فرع العبور',
  'GI-Qalyup BR': 'فرع قليوب',
  'GI-Tokh BR': 'فرع طوخ',
  'IS-El Tor BR': 'فرع الطور',
  'IS-Ismailia DC': 'مركز توزيع الإسماعيلية',
  'IS-Port Said BR': 'فرع بورسعيد',
  'IS-Suez DC': 'مركز توزيع السويس',
  'MA-Damietta BR': 'فرع دمياط',
  'MA-Minet elnasr BR': 'فرع منية النصر',
  'SH-Fakous BR': 'فرع فاقوس',
  'TA-Sadate BR': 'فرع السادات',
  'kom ombo BR': 'فرع كوم أمبو',
}

export const AGENCY_NAMES: Record<AgencyKey, string> = {
  cairo: 'ريجن القاهرة',
  giza: 'ريجن الجيزة',
  west: 'ريجن الغرب',
  east: 'ريجن الشرق',
  asyut: 'ريجن الصعيد (أسيوط)',
}

export const branchName = (code: string) => BRANCH_NAMES[code] ?? code
