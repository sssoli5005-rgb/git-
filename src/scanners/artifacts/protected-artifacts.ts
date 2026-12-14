export interface ProtectedArtifact {
  id: string;
  nameAr: string;
  nameEn: string;
  visualFeatures: string[];
  confidence: "high" | "medium";
  location: string;
  era: string;
  material?: string;
  description?: string;
  source?: string;
}

export const PROTECTED_ARTIFACTS: ProtectedArtifact[] = [
  {
    id: "nefertiti",
    nameAr: "تمثال الملكة نفرتيتي",
    nameEn: "Bust of Queen Nefertiti",
    visualFeatures: [
      "تمثال نصفي لامرأة",
      "تاج أزرق طويل ذو قمة مسطحة",
      "رقبة طويلة نحيلة",
      "شريط ملون يلتف حول التاج",
    ],
    confidence: "high",
    location: "المتحف الجديد، برلين",
    era: "عصر العمارنة، الأسرة الثامنة عشرة",
    material: "حجر جيري مصبوغ",
    description: "تمثال نصفي يصور الملكة نفرتيتي.",
    source: "https://commons.wikimedia.org/wiki/File:Nefertiti_30-01-2006.jpg",
  },
  {
    id: "tutankhamun-mask",
    nameAr: "قناع توت عنخ آمون الذهبي",
    nameEn: "Gold Mask of Tutankhamun",
    visualFeatures: [
      "قناع جنائزي بملامح ملكية",
      "غطاء رأس مخطط باللونين الأزرق والذهبي",
      "لحية ملكية مستعارة",
      "كوبرا ونسر على الجبهة",
    ],
    confidence: "high",
    location: "المتحف المصري بالتحرير، القاهرة",
    era: "الأسرة الثامنة عشرة، الدولة الحديثة",
    material: "ذهب ومواد تطعيم متنوعة",
    description: "قناع جنائزي مرتبط بدفن الملك توت عنخ آمون.",
    source: "https://commons.wikimedia.org/wiki/File:Tutankhamun_Mask.jpg",
  },
  {
    id: "great-sphinx",
    nameAr: "أبو الهول بالجيزة",
    nameEn: "Great Sphinx of Giza",
    visualFeatures: [
      "تمثال ضخم بجسم أسد ورأس إنسان",
      "غطاء رأس ملكي من نوع النمس",
      "منحوت من الصخر الجيري عند هضبة الجيزة",
    ],
    confidence: "high",
    location: "هضبة الجيزة، مصر",
    era: "الدولة القديمة؛ تُنسب تقليديًا إلى الأسرة الرابعة",
    material: "الصخر الجيري",
    description: "تُنسب صلته بالملك خفرع على نطاق واسع، مع استمرار النقاش حول التأريخ والتفسير.",
  },
  {
    id: "rosetta-stone",
    nameAr: "حجر رشيد",
    nameEn: "Rosetta Stone",
    visualFeatures: [
      "لوح من حجر داكن",
      "ثلاثة أقسام كتابية متوازية",
      "نصوص بالهيروغليفية والديموطيقية واليونانية",
    ],
    confidence: "high",
    location: "المتحف البريطاني، لندن",
    era: "العصر البطلمي، 196 ق.م",
    material: "جرانوديوريت",
    description: "يحمل مرسومًا بثلاثة أنظمة كتابة مصرية ويونانية.",
    source: "https://www.britishmuseum.org/collection/object/Y_EA24",
  },
  {
    id: "hatshepsut",
    nameAr: "حتشبسوت",
    nameEn: "Hatshepsut",
    visualFeatures: [
      "تمثال ملكي يرتدي شارات الحكم",
      "قد تظهر في بعض الصور بصفات ملكية تقليدية",
      "تختلف ملامح التمثال وملحقاته بين القطع",
    ],
    confidence: "medium",
    location: "يختلف حسب القطعة؛ من مواقع ومتاحف مصرية وعالمية",
    era: "الأسرة الثامنة عشرة، الدولة الحديثة",
    description: "حكمت حتشبسوت بوصفها ملكًا؛ لا تكفي الملامح وحدها لتحديد تمثال بعينه.",
  },
  {
    id: "ramesses-ii",
    nameAr: "رمسيس الثاني",
    nameEn: "Ramesses II",
    visualFeatures: [
      "تمثال ملكي مصري من الأسرة التاسعة عشرة",
      "قد يظهر بتاج أو غطاء رأس ملكي",
      "يلزم نقش اسمي أو مرجع بصري لتمييزه عن ملوك آخرين",
    ],
    confidence: "medium",
    location: "يختلف حسب القطعة؛ أبو سمبل ومواقع ومتاحف متعددة",
    era: "الأسرة التاسعة عشرة، الدولة الحديثة",
    description: "لا تكفي سمات الوجه وحدها لنسبة تمثال إلى رمسيس الثاني.",
  },
  {
    id: "akhenaten",
    nameAr: "إخناتون",
    nameEn: "Akhenaten",
    visualFeatures: [
      "قد تظهر بعض صور عصر العمارنة بملامح فنية ممدودة",
      "قد يظهر قرص آتون وأشعته في المشاهد المرتبطة بعصره",
      "النقوش والسياق أهم من الملامح وحدها في تحديد الهوية",
    ],
    confidence: "medium",
    location: "تل العمارنة ومجموعات متحفية متعددة",
    era: "الأسرة الثامنة عشرة، عصر العمارنة",
    description: "السمات الفنية لا تثبت وحدها أن الصورة تمثل إخناتون.",
  },
  {
    id: "djed-pillar",
    nameAr: "عمود جد",
    nameEn: "Djed Pillar",
    visualFeatures: [
      "عمود تعلوه عوارض أفقية متراكبة",
      "رمز يرتبط بالثبات وأوزيريس في سياقات مصرية قديمة",
    ],
    confidence: "medium",
    location: "يظهر في قطع ونقوش بمجموعات متعددة",
    era: "استُخدم عبر فترات متعددة من التاريخ المصري القديم",
    description: "قد يظهر كرمز مستقل أو ضمن مشاهد وقطع مختلفة.",
  },
];

function normalizeFeature(value: string): string {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, " ");
}

export function matchArtifactByFeatures(features: string[]): ProtectedArtifact | null {
  const observedFeatures = new Set(features.map(normalizeFeature).filter(Boolean));
  const matches = PROTECTED_ARTIFACTS.filter((artifact) => {
    const matchingFeatureCount = artifact.visualFeatures.filter((feature) =>
      observedFeatures.has(normalizeFeature(feature)),
    ).length;
    return matchingFeatureCount >= 2;
  });

  return matches.length === 1 ? matches[0]! : null;
}
