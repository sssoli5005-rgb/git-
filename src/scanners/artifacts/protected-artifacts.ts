export interface ProtectedArtifact {
  id: string;
  nameAr: string;
  nameEn: string;
  visualFeatures: string[];
  visualSignature: string[];
  disambiguation?: string;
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
    visualSignature: ["نفرتيتي", "nefertiti", "تاج أزرق طويل", "تمثال نصفي لامرأة"],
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
    visualSignature: ["قناع توت عنخ آمون", "tutankhamun mask", "غطاء رأس ذهبي مخطط", "لحية ملكية"],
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
    visualSignature: ["أبو الهول", "great sphinx", "جسم أسد ورأس إنسان", "غطاء رأس النمس"],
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
    visualSignature: [
      "حجر رشيد",
      "rosetta stone",
      "ثلاثة أقسام كتابية",
      "هيروغليفية وديموطيقية ويونانية",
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
    visualSignature: ["حتشبسوت", "hatshepsut", "تمثال ملكي", "نقش اسمي"],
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
    visualSignature: ["رمسيس الثاني", "ramesses ii", "تمثال ملكي", "نقش اسمي"],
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
    visualSignature: ["إخناتون", "akhenaten", "ملامح فنية ممدودة", "قرص آتون وأشعته"],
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
    visualSignature: ["عمود جد", "djed pillar", "عوارض أفقية متراكبة", "رمز الثبات"],
    confidence: "medium",
    location: "يظهر في قطع ونقوش بمجموعات متعددة",
    era: "استُخدم عبر فترات متعددة من التاريخ المصري القديم",
    description: "قد يظهر كرمز مستقل أو ضمن مشاهد وقطع مختلفة.",
  },
  {
    id: "obelisk",
    nameAr: "المسلة",
    nameEn: "Obelisk",
    visualFeatures: ["حجر طويل رباعي الأضلاع", "قمة هرمية", "نقوش هيروغليفية عمودية"],
    visualSignature: ["مسلة", "obelisk", "حجر مدبب طويل", "رباعي الأضلاع"],
    disambiguation: "لو الحجر طويل ومدبب من فوق = مسلة، مش عمود معبد",
    confidence: "high",
    location: "الكرنك، الأقصر",
    era: "الدولة الحديثة",
    material: "جرانيت أحمر من أسوان",
    description: "رمز لأشعة الشمس المصلبة، مكرس للإله رع",
  },
  {
    id: "canopic-jars",
    nameAr: "الأواني الكانوبية",
    nameEn: "Canopic Jars",
    visualFeatures: ["4 أواني متجاورة", "أغطية على شكل رؤوس", "نقوش جنائزية"],
    visualSignature: ["4 أواني", "كانوبية", "canopic", "أغطية رؤوس"],
    disambiguation: "لو 4 أواني بأغطية مختلفة = كانوبية",
    confidence: "high",
    location: "المتحف المصري",
    era: "منتشر من الدولة القديمة",
    material: "حجر جيري، ألباستر",
    description: "لحفظ أعضاء المتوفى",
  },
  {
    id: "seated-scribe",
    nameAr: "الكاتب الجالس",
    nameEn: "Seated Scribe",
    visualFeatures: ["رجل جالس قرفصاء", "يرتدي ثوب أبيض", "أمامه لفافة بردية"],
    visualSignature: ["كاتب جالس", "seated scribe", "لفافة بردية"],
    disambiguation: "لو جالس وماسك بردية = كاتب",
    confidence: "high",
    location: "المتحف المصري، القاهرة",
    era: "الدولة القديمة، الأسرة 4-5",
    material: "حجر جيري ملون",
    description: "من أشهر تماثيل الدولة القديمة",
  },
  {
    id: "narmer-palette",
    nameAr: "لوحة نارمر",
    nameEn: "Narmer Palette",
    visualFeatures: ["لوح حجري مسطح", "نقوش بارزة", "رأس ثورين", "ملك بتاج مزدوج"],
    visualSignature: ["لوحة نارمر", "narmer", "تاج مزدوج", "ثورين"],
    disambiguation: "لو لوح مسطح بنقوش بارزة = لوحة، مش حجر رشيد",
    confidence: "high",
    location: "المتحف المصري، القاهرة",
    era: "بداية الدولة القديمة، ~3100 ق.م",
    material: "حجر سليت",
    description: "توثق توحيد مصر العليا والسفلى",
  },
  {
    id: "khafre-statue",
    nameAr: "تمثال خفرع",
    nameEn: "Statue of Khafre",
    visualFeatures: ["رجل جالس على عرش", "صقر حورس خلف رأسه", "تاج أبيض", "حجر داكن"],
    visualSignature: ["خفرع", "khafre", "صقر خلف الرأس", "ديوريت"],
    disambiguation: "لو جالس + صقر خلف الرأس = خفرع",
    confidence: "high",
    location: "المتحف المصري، القاهرة",
    era: "الأسرة 4، الدولة القديمة",
    material: "حجر ديوريت",
    description: "صاحب الهرم الثاني في الجيزة",
  },
  {
    id: "isis-throne",
    nameAr: "تمثال إيزيس",
    nameEn: "Statue of Isis",
    visualFeatures: ["امرأة جالسة", "عرش على رأسها أو قرص وقرون", "جناحين مفرودين"],
    visualSignature: ["إيزيس", "isis", "عرش على الرأس", "جناحين"],
    disambiguation: "لو امرأة + عرش على الرأس = إيزيس، مش نفرتيتي",
    confidence: "high",
    location: "فيلة، الكرنك",
    era: "منتشر في كل العصور",
    description: "إلهة السحر والأمومة",
  },
  {
    id: "anubis-jackal",
    nameAr: "تمثال أنوبيس",
    nameEn: "Statue of Anubis",
    visualFeatures: ["رأس ابن آوى أسود", "جسم إنسان", "لون أسود"],
    visualSignature: ["أنوبيس", "anubis", "رأس ابن آوى", "أسود"],
    disambiguation: "لو رأس ابن آوى = أنوبيس",
    confidence: "high",
    location: "المتحف المصري",
    era: "منتشر في كل العصور",
    description: "إله التحنيط وحارس المقابر",
  },
  {
    id: "sekhmet-lioness",
    nameAr: "تمثال سخمت",
    nameEn: "Statue of Sekhmet",
    visualFeatures: ["رأس لبؤة", "جسم إنسان أنثوي", "لون أسود أو أحمر"],
    visualSignature: ["سخمت", "sekhmet", "رأس لبؤة"],
    disambiguation: "لو رأس لبؤة = سخمت",
    confidence: "high",
    location: "المتحف المصري",
    era: "الأسرة 18-19",
    description: "إلهة الحرب والشفاء",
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
