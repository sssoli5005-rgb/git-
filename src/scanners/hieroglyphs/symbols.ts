export interface HieroglyphSymbol {
  id: string;
  nameAr: string;
  nameEn: string;
  visualFeatures: string[];
  meaning: string;
  context: string;
}

export interface FamousScene {
  id: string;
  nameAr: string;
  nameEn: string;
  visualDescription: string;
  meaning: string;
  context: string;
  examples: string;
}

export const COMMON_SYMBOLS: HieroglyphSymbol[] = [
  {
    id: "ankh",
    nameAr: "عنخ",
    nameEn: "Ankh",
    visualFeatures: ["علامة تشبه الصليب تعلوها حلقة"],
    meaning: "علامة الحياة",
    context: "تظهر محمولة في صور الآلهة والملوك، وتتغير دلالتها بحسب السياق.",
  },
  {
    id: "wedjat",
    nameAr: "عين حورس (الوجات)",
    nameEn: "Wedjat Eye",
    visualFeatures: ["عين مع خطوط وعلامات زخرفية أسفلها"],
    meaning: "ترتبط بالحماية والسلامة في سياقات مصرية قديمة.",
    context: "تظهر على التمائم وبعض الأدوات الجنائزية وغيرها.",
  },
  {
    id: "scarab",
    nameAr: "الجعران",
    nameEn: "Scarab",
    visualFeatures: ["خنفساء الجعران"],
    meaning: "يرتبط بالتجدد وبالإله خبري في سياقات مصرية قديمة.",
    context: "يظهر في الحلي والتمائم والنقوش.",
  },
  {
    id: "uraeus",
    nameAr: "أوريوس",
    nameEn: "Uraeus",
    visualFeatures: ["كوبرا منتصبة"],
    meaning: "شارة ملكية ووقائية في سياقات متعددة.",
    context: "تظهر غالبًا على الجبهة في أغطية الرأس الملكية.",
  },
  {
    id: "maat-feather",
    nameAr: "ريشة ماعت",
    nameEn: "Feather of Ma'at",
    visualFeatures: ["ريشة نعامة منفردة"],
    meaning: "ترتبط بماعت ومفاهيم النظام والحق.",
    context: "تظهر، من بين سياقات أخرى، في مشاهد وزن القلب.",
  },
  {
    id: "sun-disk",
    nameAr: "قرص الشمس",
    nameEn: "Sun Disk",
    visualFeatures: ["قرص دائري وقد تخرج منه أشعة"],
    meaning: "قد يرتبط برع أو آتون بحسب النقش والسياق.",
    context: "يظهر في مشاهد دينية ملكية، ومن أشهرها فن عصر العمارنة.",
  },
  {
    id: "horus",
    nameAr: "حورس",
    nameEn: "Horus",
    visualFeatures: ["صقر أو هيئة بشرية برأس صقر"],
    meaning: "إله ارتبط بالسماء والملكية في تقاليد مصرية قديمة.",
    context: "تتعدد صور حورس وأدواره بحسب العصر والنص.",
  },
  {
    id: "isis",
    nameAr: "إيزيس",
    nameEn: "Isis",
    visualFeatures: ["امرأة قد تحمل علامة العرش أو تظهر بجناحين"],
    meaning: "إلهة ارتبطت بالحماية والأمومة والسحر في النصوص القديمة.",
    context: "تختلف شاراتها وصورها باختلاف العصر والسياق.",
  },
  {
    id: "thoth",
    nameAr: "تحوت",
    nameEn: "Thoth",
    visualFeatures: ["رجل برأس أبو منجل أو هيئة قرد البابون"],
    meaning: "إله ارتبط بالكتابة والمعرفة والحساب.",
    context: "تختلف هيئته وعلاقاته بحسب المشهد والنص.",
  },
];

export const FAMOUS_SCENES: FamousScene[] = [
  {
    id: "smiting-enemies",
    nameAr: "مشهد ضرب الأعداء",
    nameEn: "Smiting the Enemies",
    visualDescription: "ملك يرفع سلاحًا فوق أسير أو عدو في تصوير ملكي.",
    meaning: "تصوير ملكي للنصر والنظام؛ يفسر مع نصه وسياقه.",
    context: "يظهر على آثار ملكية ومعمارية من فترات مختلفة.",
    examples: "من أمثلته صور ملكية على واجهات المعابد واللوحات.",
  },
  {
    id: "weighing-heart",
    nameAr: "مشهد وزن القلب",
    nameEn: "Weighing of the Heart",
    visualDescription: "ميزان، وقلب وريشة، وقد يظهر تحوت وأوزيريس وعمعموت.",
    meaning: "مشهد من تصورات الحساب بعد الموت.",
    context: "يرتبط بنصوص وصور جنائزية، ومنها نسخ من كتاب الموتى.",
    examples: "بردية آني من أمثلة المتحف البريطاني المعروفة.",
  },
  {
    id: "offering-scene",
    nameAr: "مشهد تقديم القرابين",
    nameEn: "Offering Scene",
    visualDescription: "شخص يقدم قربانًا أمام معبود أو متوفى، وقد تظهر مائدة قرابين.",
    meaning: "تُفهم دلالته من النص والطقس المصور والسياق.",
    context: "يظهر في المقابر والمعابد واللوحات الجنائزية.",
    examples: "توجد أمثلة كثيرة في مقابر ومعابد من فترات متعددة.",
  },
  {
    id: "daily-life",
    nameAr: "مشاهد الحياة اليومية",
    nameEn: "Daily Life",
    visualDescription: "أنشطة مثل الزراعة أو الصيد أو الحرف والعمل.",
    meaning: "تسجل أنشطة اجتماعية واقتصادية، وقد تحمل دلالات جنائزية بحسب السياق.",
    context: "تظهر في بعض مقابر النبلاء ومشاهد الحياة.",
    examples: "مشاهد مقبرة نبامون من الأمثلة المعروفة.",
  },
  {
    id: "solar-journey",
    nameAr: "رحلة الشمس",
    nameEn: "Solar Journey",
    visualDescription: "مركب شمسي أو رحلة إله الشمس عبر السماء أو العالم السفلي.",
    meaning: "تتناول دورات الشمس وتجددها في نصوص دينية.",
    context: "تظهر في كتب العالم الآخر ومقابر ملكية.",
    examples: "توجد أمثلة في مقابر وادي الملوك.",
  },
  {
    id: "coronation",
    nameAr: "مشهد التتويج أو المنح الإلهي للشرعية",
    nameEn: "Coronation",
    visualDescription: "ملك مع إله أو شارات ملكية في مشهد طقسي.",
    meaning: "قد يربط الحكم بالشرعية الإلهية وفق النص والسياق.",
    context: "تظهر صور طقسية ملكية في معابد مصرية.",
    examples: "تتعدد أمثلة التتويج والطقوس الملكية عبر العصور.",
  },
  {
    id: "divine-embrace",
    nameAr: "مشهد الحماية أو الاحتضان الإلهي",
    nameEn: "Divine Embrace",
    visualDescription: "إله أو إلهة يحتضن شخصًا أو يحميه.",
    meaning: "دلالة الحماية أو الرعاية محتملة وتُقرأ في سياق النص.",
    context: "تظهر صور الحماية على جدران المقابر والتوابيت.",
    examples: "تختلف الأمثلة باختلاف الإله والنص والموقع.",
  },
  {
    id: "divine-nursing",
    nameAr: "مشهد الرضاعة الإلهية",
    nameEn: "Divine Nursing",
    visualDescription: "ملك أو طفل ملكي يرضع من إلهة.",
    meaning: "قد يؤكد الصلة الإلهية والملكية في سياق المشهد.",
    context: "تظهر أمثلة في الفن الملكي والمعابد.",
    examples: "توجد أمثلة في مشاهد حتحور وإيزيس.",
  },
  {
    id: "sun-worship",
    nameAr: "مشهد عبادة آتون",
    nameEn: "Sun Worship",
    visualDescription: "قرص شمس بأشعة تنتهي بأيدٍ، وأشخاص يؤدون طقسًا أمامه.",
    meaning: "ارتباط ديني بآتون في سياق عصر العمارنة.",
    context: "تظهر أمثلة في فن تل العمارنة.",
    examples: "نقوش ومقابر تل العمارنة.",
  },
  {
    id: "fowling-marshes",
    nameAr: "مشهد الصيد في المستنقعات",
    nameEn: "Fowling in the Marshes",
    visualDescription: "شخص في قارب يصطاد الطيور وسط نباتات المستنقع.",
    meaning: "قد يجمع بين تصوير نشاط الصيد ودلالات رمزية؛ يحدد السياق التأويل.",
    context: "يظهر في بعض مقابر النخبة.",
    examples: "مشاهد مقبرة نبامون من الأمثلة المعروفة.",
  },
];
