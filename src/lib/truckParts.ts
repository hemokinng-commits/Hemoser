import type { PartInspectionAttachment, PartSeverity, ServiceType } from '../types';

export type TruckPartModelId =
  | 'tire_wheel'
  | 'brake_chamber'
  | 'battery_bank'
  | 'turbocharger'
  | 'alternator'
  | 'radiator'
  | 'starter_motor'
  | 'air_compressor'
  | 'fuel_filter'
  | 'clutch_kit'
  | 'leaf_spring'
  | 'exhaust_dpf';

export interface TruckPartZone {
  id: string;
  labelAr: string;
  hintAr: string;
}

export interface TruckPartDefinition {
  id: TruckPartModelId;
  code: string;
  nameAr: string;
  nameEn: string;
  categoryAr: string;
  serviceType: ServiceType;
  keywords: string[];
  summaryAr: string;
  commonSymptomsAr: string[];
  zones: TruckPartZone[];
}

export interface ResolvedTruckPart {
  part: TruckPartDefinition;
  displayNameAr: string;
  displayNameEn: string;
  isCustomSearch: boolean;
}

export const SEVERITY_LABELS: Record<PartSeverity, string> = {
  minor: 'عطل بسيط / فحص',
  replace: 'يحتاج استبدال',
  critical: 'طارئ - الشاحنة متوقفة',
};

export const TRUCK_PARTS_CATALOG: TruckPartDefinition[] = [
  {
    id: 'tire_wheel',
    code: 'WHL-315-80R22',
    nameAr: 'إطار وجنط الشاحنة الثقيل',
    nameEn: 'Heavy Truck Tire & Wheel Hub',
    categoryAr: 'الإطارات والمحاور',
    serviceType: 'tire',
    keywords: ['اطار', 'إطار', 'كفر', 'تاير', 'جنط', 'بنشر', 'عجل', 'دولاب', 'tire', 'tyre', 'wheel', 'rim', 'hub', 'puncture', 'flat', 'مسمار', 'هواء الكفر', 'صرة', 'رمان'],
    summaryAr: 'إطار نقل ثقيل قياس 315/80R22.5 مع الجنط الفولاذي وصامولات الربط وصرة المحور.',
    commonSymptomsAr: ['تمزق الجدار الجانبي', 'ثقب في المداس', 'كسر أو ارتخاء الصامولات', 'تلف البلف أو تهريب هواء'],
    zones: [
      { id: 'tread', labelAr: 'المداس الخارجي للإطار', hintAr: 'ثقب، تآكل، أو انفجار السطح الملامس للطريق' },
      { id: 'sidewall', labelAr: 'الجدار الجانبي', hintAr: 'انتفاخ أو تمزق جانبي نتيجة ضغط أو ضربة' },
      { id: 'rim', labelAr: 'الجنط والشفة المعدنية', hintAr: 'انحناء، شرخ، أو تسريب من حافة الجنط' },
      { id: 'hub', labelAr: 'الصرة والمسامير (الفلنجة)', hintAr: 'كسر مسمار أو ارتخاء صامولات أو سخونة الصرة' },
    ],
  },
  {
    id: 'brake_chamber',
    code: 'BRK-AIR-3030',
    nameAr: 'أسطوانة فرامل الهواء والهوب',
    nameEn: 'Air Brake Chamber & Rotor',
    categoryAr: 'نظام الفرامل الهوائية',
    serviceType: 'other',
    keywords: ['فرامل', 'بريك', 'بريكات', 'هوب', 'فحمات', 'قماش', 'درام', 'اسطوانة فرامل', 'أسطوانة', 'رداخ', 'تنسيم', 'brake', 'rotor', 'disc', 'caliper', 'chamber', 'abs', 'فرامل هواء'],
    summaryAr: 'مجموعة فرامل هواء شاحنات مع قرص الهوب، الكليبر، وحجرة الضغط (30/30).',
    commonSymptomsAr: ['تهريب هواء من الرداخ', 'عضّة فرامل أو سخونة الهوب', 'تآكل الفحمات', 'صوت احتكاك حاد'],
    zones: [
      { id: 'rotor', labelAr: 'قرص الهوب (الديسك)', hintAr: 'خدوش عميقة، تشققات حرارية، أو اعوجاج' },
      { id: 'caliper', labelAr: 'الكليبر والفحمات', hintAr: 'تعليق الكليبر أو تآكل تيل الفرامل' },
      { id: 'chamber', labelAr: 'أسطوانة الهواء (الرداخ)', hintAr: 'تمزق الحجاب أو تهريب هواء قوي' },
      { id: 'line', labelAr: 'لي الهواء والصمام', hintAr: 'قطع أو ارتخاء في وصلات ضغط الهواء' },
    ],
  },
  {
    id: 'battery_bank',
    code: 'ELE-BAT-24V',
    nameAr: 'بنك بطاريات 24V والكابلات',
    nameEn: 'Dual 24V Battery Bank',
    categoryAr: 'النظام الكهربائي',
    serviceType: 'battery',
    keywords: ['بطارية', 'بطاريات', 'اشتراك', 'كهرباء', 'أصبع', 'اصبع', 'كابل', 'فيوز', 'battery', 'batteries', '24v', '12v', 'jump', 'cable', 'terminal', 'dead'],
    summaryAr: 'زوج بطاريات شاحنات ثقيلة (2×12V موصلة على التوالي 24V) مع الأصابع وكابل التوصيل.',
    commonSymptomsAr: ['ضعف تشغيل المحرك', 'تأكسد أصابع البطارية', 'ذوبان الكابل أو قطع التوصيل', 'تفريغ كامل للشحنة'],
    zones: [
      { id: 'cell_a', labelAr: 'البطارية الأمامية', hintAr: 'تفريغ، انتفاخ، أو تسريب أسيد' },
      { id: 'cell_b', labelAr: 'البطارية الخلفية', hintAr: 'ضعف جهد أو قصر داخلي بالخلايا' },
      { id: 'terminals', labelAr: 'الأصابع والوصلات النحاسية', hintAr: 'تكلس، احتراق، أو ارتخاء المشابك' },
      { id: 'tray', labelAr: 'القاعدة وحزام التثبيت', hintAr: 'اهتزاز شديد أو كسر القاعدة الحديدية' },
    ],
  },
  {
    id: 'turbocharger',
    code: 'ENG-TRB-HX40',
    nameAr: 'التيربو / الشاحن التوربيني',
    nameEn: 'Turbocharger Assembly',
    categoryAr: 'المحرك والسحب',
    serviceType: 'other',
    keywords: ['تيربو', 'تربو', 'توربو', 'شاحن', 'دخان اسود', 'دخان ابيض', 'صفير', 'turbo', 'turbocharger', 'boost', 'impeller', 'wastegate'],
    summaryAr: 'شاحن توربيني للمحركات الثقيلة بجزأي السحب البارد (ألمنيوم) والعادم الساخن (حديد زهر) وقلب الزيت.',
    commonSymptomsAr: ['دخان كثيف من العادم', 'ضعف عزم شديد', 'صوت صفير معدني مرتفع', 'تهريب زيت إلى السحب'],
    zones: [
      { id: 'compressor', labelAr: 'غرفة السحب الباردة (الألمنيوم)', hintAr: 'كسر ريش السحب أو تهريب هواء التيربو' },
      { id: 'turbine', labelAr: 'غرفة العادم الساخنة', hintAr: 'شرخ حراري أو انسداد وتلف الفراشة' },
      { id: 'center', labelAr: 'قلب التيربو ومجرى الزيت', hintAr: 'تلف البيرنغ أو تهريب زيت شديد' },
      { id: 'actuator', labelAr: 'منظم الضغط (الأكشويتور)', hintAr: 'تعليق صمام البوابة أو عطل الحساس' },
    ],
  },
  {
    id: 'alternator',
    code: 'ELE-ALT-150A',
    nameAr: 'الدينامو / مولد الكهرباء',
    nameEn: 'Heavy-Duty Alternator',
    categoryAr: 'النظام الكهربائي',
    serviceType: 'battery',
    keywords: ['دينامو', 'دينمو', 'مولد', 'شاحن بطارية', 'بكرة', 'سير الدينامو', 'فحمات دينامو', 'alternator', 'charging', 'pulley', 'belt', 'voltage'],
    summaryAr: 'دينامو شحن 24V/150A بغطاء ألمنيوم مهوى وملفات نحاسية وبكرة السير وكتاوت الشحن.',
    commonSymptomsAr: ['لمبة البطارية مضاءة', 'انخفاض الفولت أثناء السير', 'انقطاع سير أو قفل البكرة', 'صوت رمان بلي'],
    zones: [
      { id: 'pulley', labelAr: 'البكرة والسير', hintAr: 'انحشار البكرة، كسرها، أو انقطاع السير' },
      { id: 'housing', labelAr: 'الغلاف الأمامي والخلفي', hintAr: 'كسر قواعد التثبيت أو حرارة مرتفعة' },
      { id: 'stator', labelAr: 'الملفات النحاسية الداخلية', hintAr: 'احتراق الملف أو رائحة تماس كهربائي' },
      { id: 'regulator', labelAr: 'منظم الشحن (الكتاوت)', hintAr: 'تذبذب الشحن أو توقف الشحن كلياً' },
    ],
  },
  {
    id: 'radiator',
    code: 'CLG-RAD-HD01',
    nameAr: 'الردياتير ومروحة التبريد',
    nameEn: 'Radiator & Cooling Fan',
    categoryAr: 'نظام التبريد',
    serviceType: 'other',
    keywords: ['ردياتير', 'راديتر', 'رديتر', 'مروحة', 'تبريد', 'حرارة', 'ماء', 'خرطوش', 'طرمبة ماء', 'قربة', 'radiator', 'cooling', 'fan', 'overheat', 'coolant', 'hose', 'leak'],
    summaryAr: 'ردياتير ألمنيوم عالي السعة لشاحنات الديزل مع الخزانات الجانبية ومروحة التبريد والخراطيم.',
    commonSymptomsAr: ['ارتفاع حرارة المحرك', 'تهريب سائل التبريد', 'انفجار خرطوش الماء', 'توقف أو كسر ريش المروحة'],
    zones: [
      { id: 'core', labelAr: 'قلب وشرائح الردياتير', hintAr: 'ثقب، تهريب مياه، أو انسداد الشرائح' },
      { id: 'tanks', labelAr: 'الخزان العلوي والسفلي', hintAr: 'شرخ في الخزان أو تسريب من الجوان' },
      { id: 'fan', labelAr: 'مروحة التبريد والكلتش', hintAr: 'كسر ريش المروحة أو تعطل كلتش المروحة' },
      { id: 'hoses', labelAr: 'خراطيم المياه والقفيز', hintAr: 'انفجار خرطوش أو ارتخاء مشبك' },
    ],
  },
  {
    id: 'starter_motor',
    code: 'ELE-STR-24V7',
    nameAr: 'السلف / بادئ الحركة',
    nameEn: 'Starter Motor Assembly',
    categoryAr: 'النظام الكهربائي',
    serviceType: 'battery',
    keywords: ['سلف', 'دقمة', 'مارش', 'بادئ', 'تشغيل', 'طقطقة', 'starter', 'solenoid', 'crank', 'bendix', 'ignition'],
    summaryAr: 'سلف ثقيل 24V مزود بالدقمة الكهربائية (السولينويد) وترس البندكس الأمامي.',
    commonSymptomsAr: ['صوت تكتكة بدون دوران', 'عدم استجابة عند التشغيل', 'احتراق الدقمة', 'تآكل أسنان ترس السلف'],
    zones: [
      { id: 'solenoid', labelAr: 'دقمة السلف (السولينويد)', hintAr: 'عدم توصيل الكهرباء أو احتراق الملف' },
      { id: 'pinion', labelAr: 'ترس البندكس الأمامي', hintAr: 'تفويت دوران أو كسر أسنان الترس' },
      { id: 'motor', labelAr: 'موتور السلف الرئيسي', hintAr: 'تلف الفحمات أو احتراق الموبينة' },
      { id: 'mount', labelAr: 'قواعد وأطراف التوصيل', hintAr: 'ارتخاء المسامير أو كابل الكهرباء الرئيسي' },
    ],
  },
  {
    id: 'air_compressor',
    code: 'AIR-CMP-2CYL',
    nameAr: 'كمبروسور الهواء ومجفف الضغط',
    nameEn: 'Air Brake Compressor',
    categoryAr: 'نظام الهواء',
    serviceType: 'other',
    keywords: ['كمبروسور', 'كمبروسر', 'ضاغط هواء', 'هواء', 'دبة هواء', 'مجفف هواء', 'بلف هواء', 'خزان هواء', 'compressor', 'air', 'dryer', 'valve', 'pressure', 'leak'],
    summaryAr: 'ضاغط هواء بأسطوانتين لتزويد نظام الفرامل والتعليق الهوائي بالضغط اللازم مع خطوط الخرج.',
    commonSymptomsAr: ['بطء تعبئة خزانات الهواء', 'عدم ارتفاع الضغط', 'وجود زيت أو ماء في الهواء', 'تهريب من الصمام'],
    zones: [
      { id: 'head', labelAr: 'رأس الضاغط والبلوف', hintAr: 'ضعف ضغط أو تلف بلوف السحب والطرد' },
      { id: 'cylinders', labelAr: 'الأسطوانات والشنابر', hintAr: 'تهريب زيت إلى خطوط الهواء' },
      { id: 'outlet', labelAr: 'ماسورة الطرد ومجفف الهواء', hintAr: 'انسداد أو شرخ في أنبوب الضغط العالي' },
      { id: 'drive', labelAr: 'بكرة / ترس الإدارة', hintAr: 'صوت طقطقة أو كسر وصلة الإدارة' },
    ],
  },
  {
    id: 'fuel_filter',
    code: 'FUL-FLT-SEP2',
    nameAr: 'طرمبة وفلاتر الديزل',
    nameEn: 'Diesel Fuel Pump & Filter',
    categoryAr: 'نظام الوقود',
    serviceType: 'fuel',
    keywords: ['وقود', 'ديزل', 'سولار', 'طرمبة', 'فلتر ديزل', 'مضخة', 'بخاخ', 'بخاخات', 'فاصل ماء', 'fuel', 'diesel', 'pump', 'filter', 'injector', 'water separator'],
    summaryAr: 'وحدة فلترة الديزل المزدوجة مع فاصل المياه، رأس الضخ اليدوي، ومضخة الوقود المساعدة.',
    commonSymptomsAr: ['تقطيع المحرك أثناء السير', 'انسداد الفلتر بالأوساخ أو الماء', 'سحب هواء لدورة الديزل', 'تهريب وقود'],
    zones: [
      { id: 'primary', labelAr: 'فلتر الديزل الأساسي', hintAr: 'انسداد كامل أو تسريب من الجوان' },
      { id: 'separator', labelAr: 'فاصل المياه السفلي', hintAr: 'امتلاء الكوب بالماء أو كسر البلف' },
      { id: 'pump', labelAr: 'طرمبة التحضير والضخ', hintAr: 'ضعف ضغط الوقود أو سحب هواء' },
      { id: 'lines', labelAr: 'ليات الوقود الراجعة والمغذية', hintAr: 'تلف لي الديزل أو تهريب عند الوصلة' },
    ],
  },
  {
    id: 'clutch_kit',
    code: 'TRN-CLT-430',
    nameAr: 'الكلتش / صحن وديسك القابض',
    nameEn: 'Heavy Clutch Kit & Flywheel',
    categoryAr: 'القير ونقل الحركة',
    serviceType: 'towing',
    keywords: ['كلتش', 'قير', 'جير', 'ديسك', 'صحن كلتش', 'فحمة كلتش', 'حذاف', 'عمود دوران', 'كردان', 'صليب', 'clutch', 'flywheel', 'transmission', 'gearbox', 'driveshaft'],
    summaryAr: 'طقم قابض ثقيل 430 مم يشمل الحذاف المسنن، قرص الديسك الاحتكاكي، غطاء الضغط، وفحمة الكلتش.',
    commonSymptomsAr: ['انزلاق الكلتش وفقدان العزم', 'صعوبة تعشيق القير', 'رائحة احتراق قوية', 'صوت خشونة عند الدعس'],
    zones: [
      { id: 'flywheel', labelAr: 'الحذاف المسنن (الفلنويل)', hintAr: 'تآكل السطح أو كسر أسنان الترس' },
      { id: 'disc', labelAr: 'صحن الاحتكاك (الديسك)', hintAr: 'احتراق المادة الاحتكاكية أو كسر السبرنجات' },
      { id: 'pressure', labelAr: 'غطاء الضغط (الريش)', hintAr: 'ضعف أو كسر ريش الضغط' },
      { id: 'bearing', labelAr: 'فحمة الكلتش (الرمان)', hintAr: 'صوت صفير أو انهيار الفحمة' },
    ],
  },
  {
    id: 'leaf_spring',
    code: 'SUS-LSP-HD5',
    nameAr: 'السست وبالون التعليق',
    nameEn: 'Suspension Leaf Spring & Air Bag',
    categoryAr: 'نظام التعليق',
    serviceType: 'towing',
    keywords: ['سست', 'سستة', 'بالون', 'قربة هواء', 'مساعد', 'مساعدات', 'تعليق', 'ياي', 'مقص', 'بوشات', 'مقطورة', 'spring', 'leaf', 'airbag', 'suspension', 'shock', 'bushing', 'trailer'],
    summaryAr: 'حزمة سست تعليق ثقيلة متعددة الشرائح مع أقفال U-Bolt ومساعد الصدمات ومنفاخ الهواء.',
    commonSymptomsAr: ['كسر شريحة سستة', 'ميلان الشاحنة أو المقطورة', 'انفجار بالون الهواء', 'صوت طقطقة مع المطبات'],
    zones: [
      { id: 'leaves', labelAr: 'شرائح السست الفولاذية', hintAr: 'شرخ أو كسر كامل في إحدى الشرائح' },
      { id: 'ubolt', labelAr: 'أقفال U-Bolt والربط', hintAr: 'ارتخاء أو انقطاع مسمار التثبيت' },
      { id: 'airbag', labelAr: 'بالون الهواء (قربة التعليق)', hintAr: 'ثقب أو انفجار البالون المطاطي' },
      { id: 'shock', labelAr: 'مساعد الصدمات', hintAr: 'تهريب زيت أو تلف جلب التثبيت' },
    ],
  },
  {
    id: 'exhaust_dpf',
    code: 'EXH-DPF-SCR',
    nameAr: 'الشكمان وفلتر البيئة (DPF)',
    nameEn: 'Exhaust DPF & Muffler',
    categoryAr: 'العادم والبيئة',
    serviceType: 'other',
    keywords: ['شكمان', 'عادم', 'دبة بيئة', 'كنداسة', 'فلتر بيئة', 'ادبلو', 'حساس شكمان', 'exhaust', 'dpf', 'muffler', 'scr', 'adblue', 'def', 'sensor', 'pipe'],
    summaryAr: 'أسطوانة عادم وفلتر جزيئات الديزل (DPF) مع أنابيب السحب والخرج وحساسات الحرارة والأكسجين.',
    commonSymptomsAr: ['انسداد فلتر البيئة وضعف العزم', 'رسالة خطأ DPF / AdBlue', 'تهريب غاز العادم', 'كسر مواسير أو مشابك'],
    zones: [
      { id: 'canister', labelAr: 'جسم دبة البيئة (DPF)', hintAr: 'انسداد داخلي أو شرخ باللحام' },
      { id: 'inlet', labelAr: 'ماسورة الدخول والمشبك', hintAr: 'تسريب عادم أو كسر القفيز' },
      { id: 'outlet', labelAr: 'ماسورة الخرج', hintAr: 'انقطاع أو ميلان ماسورة الشكمان' },
      { id: 'sensors', labelAr: 'حساسات الحرارة والضغط', hintAr: 'عطل حساس أو قطع في الأسلاك' },
    ],
  },
];

function normalizeArabicText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\u064B-\u0652]/g, '')
    .replace(/\s+/g, ' ');
}

export function searchTruckParts(query: string): TruckPartDefinition[] {
  const norm = normalizeArabicText(query);
  if (!norm) return TRUCK_PARTS_CATALOG;

  const tokens = norm.split(' ').filter(Boolean);

  return TRUCK_PARTS_CATALOG.map((part) => {
    const haystack = normalizeArabicText(
      [
        part.nameAr,
        part.nameEn,
        part.code,
        part.categoryAr,
        part.summaryAr,
        ...part.keywords,
        ...part.zones.map((z) => z.labelAr),
      ].join(' ')
    );

    let score = 0;
    if (haystack.includes(norm)) score += 10;
    for (const kw of part.keywords) {
      const nkw = normalizeArabicText(kw);
      if (norm === nkw) score += 20;
      else if (nkw.length >= 3 && norm.includes(nkw)) score += 7;
      else if (norm.length >= 3 && nkw.includes(norm)) score += 6;
    }
    for (const tok of tokens) {
      if (tok.length >= 3 && haystack.includes(tok)) score += 3;
    }
    return { part, score };
  })
    .filter((entry) => entry.score >= 6)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.part);
}

export function resolvePartForSearch(query: string): ResolvedTruckPart {
  const trimmed = query.trim();
  const matches = searchTruckParts(trimmed);
  if (!trimmed) {
    const first = TRUCK_PARTS_CATALOG[0];
    return {
      part: first,
      displayNameAr: first.nameAr,
      displayNameEn: first.nameEn,
      isCustomSearch: false,
    };
  }
  if (matches.length > 0) {
    const best = matches[0];
    return {
      part: best,
      displayNameAr: best.nameAr,
      displayNameEn: best.nameEn,
      isCustomSearch: false,
    };
  }

  // Fallback: map any arbitrary searched part name onto an interactive 3D diagnostic model
  // so drivers can ALWAYS inspect, mark a zone, and send ANY broken part.
  const norm = normalizeArabicText(trimmed);
  let fallback = TRUCK_PARTS_CATALOG[3]; // turbocharger (rich mechanical assembly)
  if (/سلك|فيش|كمبيوتر|حساس|لمب|ضوء|نور|انوار|شاحن|كشاف|wire|light|ecu|sensor/.test(norm)) {
    fallback = TRUCK_PARTS_CATALOG[4]; // alternator (electrical)
  } else if (/ماء|ميه|مبرد|حرار|لي|ثرموستات|thermostat|water/.test(norm)) {
    fallback = TRUCK_PARTS_CATALOG[5]; // radiator
  } else if (/زيت|مكينه|محرك|سلندر|بستم|رأس|oil|engine|piston/.test(norm)) {
    fallback = TRUCK_PARTS_CATALOG[3]; // turbo / engine
  } else if (/مقطور|سحب|ونش|هوك|وصلة|قفل|tow|hitch|lock/.test(norm)) {
    fallback = TRUCK_PARTS_CATALOG[10]; // leaf spring / trailer suspension
  }

  return {
    part: fallback,
    displayNameAr: trimmed,
    displayNameEn: `Custom Part (${fallback.nameEn} View)`,
    isCustomSearch: true,
  };
}

export function getPartById(partId: string): TruckPartDefinition {
  return TRUCK_PARTS_CATALOG.find((p) => p.id === partId) || TRUCK_PARTS_CATALOG[0];
}

export function mapPartToServiceType(partId: string): ServiceType {
  return getPartById(partId).serviceType;
}

export function formatPartInspectionSummary(inspection: PartInspectionAttachment): string {
  const parts = [
    `قطعة 3D: ${inspection.partNameAr} (${inspection.partCode})`,
    `منطقة العطل: ${inspection.damagedZoneLabelAr}`,
    `درجة العطل: ${SEVERITY_LABELS[inspection.severity]}`,
  ];
  if (inspection.notes?.trim()) {
    parts.push(`ملاحظة السائق: ${inspection.notes.trim()}`);
  }
  return parts.join(' | ');
}
