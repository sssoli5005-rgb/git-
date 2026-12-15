// ============================================================
// ملف قاعدة البيانات الشامل - ماسح الآثار + الهيروغليفي
// ============================================================

// === Interfaces ===

export interface ProtectedArtifact {
  id: string;
  nameAr: string;
  nameEn: string;
  visualSignature: string[];
  disambiguation: string;
  confidence: 'high' | 'medium';
  location: string;
  era: string;
  material?: string;
  story: string;
  sources: string[];
}

export interface HieroglyphSymbol {
  id: string;
  nameAr: string;
  nameEn: string;
  visualSignature: string[];
  meaning: string;
  context: string;
  story: string;
  associatedWith: string;
  sources: string[];
}

export interface FamousScene {
  id: string;
  nameAr: string;
  nameEn: string;
  visualDescription: string;
  meaning: string;
  context: string;
  story: string;
  examples: string;
  sources: string[];
}

// ============================================================
// الجزء الأول: ماسح الآثار (50+ قطعة)
// ============================================================

export const PROTECTED_ARTIFACTS: ProtectedArtifact[] = [
  // === الفراعنة والملوك ===
  {
    id: 'nefertiti',
    nameAr: 'تمثال نفرتيتي',
    nameEn: 'Bust of Nefertiti',
    visualSignature: ['تاج أسطواني أزرق', 'رقبة طويلة', 'وجه أنثوي متماثل', 'كحل أسود'],
    disambiguation: 'لو تاج أزرق أسطواني + رقبة طويلة = نفرتيتي',
    confidence: 'high',
    location: 'متحف برلين الجديد (Neues Museum)، ألمانيا',
    era: 'الأسرة 18، عهد إخناتون (~1345 ق.م)',
    material: 'حجر جيري مغطى بالجصس',
    story: 'نحتها النحات تحتمس في ورشته بتل العمارنة. اكتشفها الألماني Ludwig Borchardt عام 1912. تعتبر من أشهر القطع الأثرية في العالم ورمز للجمال الفرعوني.',
    sources: ['Neues Museum Berlin', 'egyptianmuseum.gov.eg']
  },
  {
    id: 'tutankhamun-mask',
    nameAr: 'قناع توت عنخ آمون الذهبي',
    nameEn: 'Mask of Tutankhamun',
    visualSignature: ['قناع ذهبي', 'خطوط زرقاء وذهبية', 'لحية مستعارة', 'كوبرا ونسر'],
    disambiguation: 'لو قناع ذهبي بوجه شاب + كوبرا ونسر = توت عنخ آمون',
    confidence: 'high',
    location: 'المتحف المصري الكبير، الجيزة',
    era: 'الأسرة 18، الدولة الحديثة (1332-1323 ق.م)',
    material: 'ذهب خالص + لازورد + فيروز + عقيق',
    story: 'اكتشفه Howard Carter عام 1922 في وادي الملوك. يزن 11 كجم من الذهب الخالص. وجه توت عنخ آمون الشاب الذي حكم مصر وهو في التاسعة من عمره.',
    sources: ['Grand Egyptian Museum', 'egyptianmuseum.gov.eg']
  },
  {
    id: 'ramesses-ii',
    nameAr: 'تمثال رمسيس الثاني',
    nameEn: 'Statue of Ramesses II',
    visualSignature: ['وجه ذكوري قوي', 'أنف بارز كبير', 'شفة سميكة', 'تاج نمس'],
    disambiguation: 'لو وجه فرعوني بأنف بارز جداً + شفة سميكة = رمسيس الثاني',
    confidence: 'high',
    location: 'أبو سمبل / المتحف المصري / معبد الأقصر',
    era: 'الأسرة 19 (~1279-1213 ق.م)',
    material: 'جرانيت / حجر جيري',
    story: 'أعظم فراعنة مصر، حكم 66 سنة. بنى أبو سمبل ومعبد الأقصر. خاض معركة قادش الشهيرة. عُرف بـ "رمسيس العظيم".',
    sources: ['egyptianmuseum.gov.eg', 'Abu Simbel temples']
  },
  {
    id: 'khafre',
    nameAr: 'تمثال خفرع',
    nameEn: 'Statue of Khafre',
    visualSignature: ['جالس على عرش', 'صقر حورس خلف الرأس', 'حجر داكن', 'تاج أبيض'],
    disambiguation: 'لو جالس + صقر خلف الرأس + حجر داكن = خفرع',
    confidence: 'high',
    location: 'المتحف المصري، القاهرة',
    era: 'الأسرة 4، الدولة القديمة (~2500 ق.م)',
    material: 'حجر ديوريت',
    story: 'صاحب الهرم الثاني في الجيزة وأبو الهول. التمثال يظهره محمياً من الإله حورس على شكل صقر.',
    sources: ['egyptianmuseum.gov.eg']
  },
  {
    id: 'hatshepsut',
    nameAr: 'تمثال حتشبسوت',
    nameEn: 'Statue of Hatshepsut',
    visualSignature: ['وجه أنثوي', 'لحية مستعارة ملكية', 'تاج مزدوج'],
    disambiguation: 'لو امرأة بلحية مستعارة = حتشبسوت',
    confidence: 'high',
    location: 'معبد الدير البحري / متحف المتروبوليتان',
    era: 'الأسرة 18 (~1479-1458 ق.م)',
    material: 'حجر جيري / جرانيت',
    story: 'المرأة الوحيدة التي حكمت مصر كفرعون كامل الصلاحيات. بنت معبد الدير البحري الرائع. أرسلت بعثات تجارية إلى بلاد بونت.',
    sources: ['Metropolitan Museum', 'Deir el-Bahari']
  },
  {
    id: 'akhenaten',
    nameAr: 'تمثال إخناتون',
    nameEn: 'Statue of Akhenaten',
    visualSignature: ['وجه ممدود', 'ذقن طويل', 'شفتان ممتلئتان', 'بطن بارز', 'ستايل غريب'],
    disambiguation: 'لو وجه ممدود بشكل غريب + بطن بارز = إخناتون',
    confidence: 'high',
    location: 'تل العمارنة / متحف القاهرة / متحف برلين',
    era: 'الأسرة 18 (~1353-1336 ق.م)',
    material: 'حجر جيري',
    story: 'فرعون التوحيد الذي عبد الإله آتون (قرص الشمس) بدلاً من آمون. نقل العاصمة لتل العمارنة. أبو توت عنخ آمون.',
    sources: ['Amarna Project', 'egyptianmuseum.gov.eg']
  },
  {
    id: 'amenhotep-iii',
    nameAr: 'تمثال أمنحوتب الثالث',
    nameEn: 'Statue of Amenhotep III',
    visualSignature: ['تمثال ضخم جالس', 'كوارتزيت أحمر', 'تاج نمس'],
    disambiguation: 'لو تمثال ضخم أحمر جالس = أمنحوتب الثالث',
    confidence: 'medium',
    location: 'معبد الأقصر / تمثالا ممنون',
    era: 'الأسرة 18 (~1391-1353 ق.م)',
    material: 'كوارتزيت أحمر',
    story: 'من أعظم فراعنة الدولة الحديثة. بنى معبد الأقصر وتمثالي ممنون الشهيرين.',
    sources: ['Luxor Temple', 'Colossi of Memnon']
  },
  {
    id: 'thutmose-iii',
    nameAr: 'تمثال تحتمس الثالث',
    nameEn: 'Statue of Thutmose III',
    visualSignature: ['جالس', 'تاج مزدوج', 'وجه هادئ', 'مسلة'],
    disambiguation: 'لو تمثال جالس هادئ + مسلة = تحتمس الثالث',
    confidence: 'medium',
    location: 'الكرنك / المتحف المصري',
    era: 'الأسرة 18 (~1479-1425 ق.م)',
    material: 'حجر جيري / جرانيت',
    story: 'نابليون مصر القديمة. أعظم قائد عسكري في التاريخ المصري.',
    sources: ['Karnak Temple', 'egyptianmuseum.gov.eg']
  },
  {
    id: 'cleopatra',
    nameAr: 'تمثال كليوباترا',
    nameEn: 'Statue of Cleopatra',
    visualSignature: ['وجه أنثوي', 'تاج بطلمي', 'أسلوب يوناني-مصري مختلط'],
    disambiguation: 'لو أسلوب يوناني-مصري مختلط = كليوباترا',
    confidence: 'medium',
    location: 'المتحف البريطاني / متاحف عالمية',
    era: 'العصر البطلمي (~51-30 ق.م)',
    material: 'رخام / بازلت',
    story: 'آخر ملوك مصر القديمة. حكمت مع يوليوس قيصر ثم مارك أنطوني.',
    sources: ['British Museum']
  },

  // === الآلهة ===
  {
    id: 'horus',
    nameAr: 'تمثال حورس',
    nameEn: 'Statue of Horus',
    visualSignature: ['رأس صقر', 'جسم إنسان', 'تاج مزدوج'],
    disambiguation: 'لو رأس صقر = حورس (مش تحوت)',
    confidence: 'high',
    location: 'معبد إدفو / الكرنك',
    era: 'منتشر في كل العصور',
    material: 'حجر جيري / برونز',
    story: 'إله السماء والملكية. ابن إيزيس وأوزوريس. كل الفراعنة كانوا تجسيداً لحورس.',
    sources: ['Edfu Temple', 'Gardiner Egyptian Grammar']
  },
  {
    id: 'isis',
    nameAr: 'تمثال إيزيس',
    nameEn: 'Statue of Isis',
    visualSignature: ['امرأة', 'عرش على الرأس أو قرص وقرون', 'جناحين مفرودين'],
    disambiguation: 'لو امرأة + عرش على الرأس أو جناحين = إيزيس',
    confidence: 'high',
    location: 'فيلة / الكرنك / متاحف عالمية',
    era: 'منتشر في كل العصور',
    material: 'حجر جيري / برونز',
    story: 'إلهة السحر والأمومة. جمعت أشلاء أوزوريس وأنجبت حورس.',
    sources: ['Philae Temple', 'Gardiner']
  },
  {
    id: 'anubis',
    nameAr: 'تمثال أنوبيس',
    nameEn: 'Statue of Anubis',
    visualSignature: ['رأس ابن آوى', 'لون أسود', 'جسم إنسان'],
    disambiguation: 'لو رأس ابن آوى أسود = أنوبيس',
    confidence: 'high',
    location: 'المتحف المصري / مقبرة توت عنخ آمون',
    era: 'منتشر في كل العصور',
    material: 'خشب مذهب / حجر',
    story: 'إله التحنيط وحارس المقابر. يرشد أرواح الموتى للآخرة.',
    sources: ['egyptianmuseum.gov.eg']
  },
  {
    id: 'thoth',
    nameAr: 'تمثال تحوت',
    nameEn: 'Statue of Thoth',
    visualSignature: ['رأس أبو منجل', 'منقار طويل منحني', 'هلال قمر'],
    disambiguation: 'لو منقار طويل منحني = تحوت (مش حورس)',
    confidence: 'high',
    location: 'المتحف المصري / متاحف عالمية',
    era: 'منتشر في كل العصور',
    material: 'برونز / حجر',
    story: 'إله الحكمة والكتابة والقمر. اخترع الكتابة الهيروغليفية.',
    sources: ['Gardiner', 'British Museum']
  },
  {
    id: 'sekhmet',
    nameAr: 'تمثال سخمت',
    nameEn: 'Statue of Sekhmet',
    visualSignature: ['رأس لبؤة', 'جسم أنثوي', 'قرص شمس'],
    disambiguation: 'لو رأس لبؤة = سخمت (مش باستت)',
    confidence: 'high',
    location: 'المتحف المصري / الكرنك',
    era: 'الأسرة 18-19',
    material: 'جرانيت أسود',
    story: 'إلهة الحرب والشفاء. زوجة بتاح. رمسيس الثاني بنى لها مئات التماثيل.',
    sources: ['Karnak', 'egyptianmuseum.gov.eg']
  },
  {
    id: 'bastet',
    nameAr: 'تمثال باستت',
    nameEn: 'Statue of Bastet',
    visualSignature: ['رأس قطة', 'جسم أنثوي', 'أذنان مدببتان'],
    disambiguation: 'لو رأس قطة = باستت (مش سخمت)',
    confidence: 'high',
    location: 'المتحف البريطاني / المتحف المصري',
    era: 'منتشر في كل العصور',
    material: 'برونز',
    story: 'إلهة المنزل والخصوبة والحماية. مركز عبادتها في تل بسطة.',
    sources: ['British Museum']
  },
  {
    id: 'sobek',
    nameAr: 'تمثال سوبك',
    nameEn: 'Statue of Sobek',
    visualSignature: ['رأس تمساح', 'جسم إنسان'],
    disambiguation: 'لو رأس تمساح = سوبك',
    confidence: 'high',
    location: 'معبد كوم أمبو / المتحف المصري',
    era: 'منتشر في كل العصور',
    material: 'حجر جيري / برونز',
    story: 'إله النيل والخصوبة والقوة. التماسيح كانت مقدسة في عهده.',
    sources: ['Kom Ombo Temple']
  },
  {
    id: 'osiris',
    nameAr: 'تمثال أوزوريس',
    nameEn: 'Statue of Osiris',
    visualSignature: ['مومياء الشكل', 'يدان متقاطعتان', 'تاج أتيّف', 'لون أخضر'],
    disambiguation: 'لو مومياء واقفة بتاج أتيّف = أوزوريس',
    confidence: 'high',
    location: 'أبيدوس / متاحف عالمية',
    era: 'منتشر في كل العصور',
    material: 'حجر جيري / برونز',
    story: 'إله الآخرة والبعث. قتله أخوه ست ثم أحياه إيزيس.',
    sources: ['Abydos', 'Gardiner']
  },
  {
    id: 'ptah',
    nameAr: 'تمثال بتاح',
    nameEn: 'Statue of Ptah',
    visualSignature: ['مومياء الشكل', 'جمجمة محلوقة', 'لحية مستقيمة', 'صولجان واس'],
    disambiguation: 'لو مومياء بجمجمة محلوقة = بتاح',
    confidence: 'medium',
    location: 'منف / المتحف المصري',
    era: 'منتشر في كل العصور',
    material: 'حجر جيري',
    story: 'إله الخلق والحرفيين. مركز عبادته في منف.',
    sources: ['Memphis', 'egyptianmuseum.gov.eg']
  },
  {
    id: 'amun-ra',
    nameAr: 'تمثال آمون رع',
    nameEn: 'Statue of Amun-Ra',
    visualSignature: ['رجل جالس', 'تاج ريشتين طويلتين', 'صولجان'],
    disambiguation: 'لو تاج بريشتين طويلتين = آمون رع',
    confidence: 'medium',
    location: 'الكرنك / الأقصر',
    era: 'الدولة الحديثة',
    material: 'ذهب / حجر',
    story: 'ملك الآلهة. مركز عبادته في الكرنك.',
    sources: ['Karnak Temple']
  },
  {
    id: 'hathor',
    nameAr: 'تمثال حتحور',
    nameEn: 'Statue of Hathor',
    visualSignature: ['امرأة', 'أذني بقرة أو قرص بين قرنين', 'وجه ودود'],
    disambiguation: 'لو امرأة بقرص بين قرنين = حتحور',
    confidence: 'high',
    location: 'دندرة / المتحف المصري',
    era: 'منتشر في كل العصور',
    material: 'حجر جيري',
    story: 'إلهة الحب والجمال والموسيقى والأمومة.',
    sources: ['Dendera Temple']
  },
  {
    id: 'bes',
    nameAr: 'تمثال بس',
    nameEn: 'Statue of Bes',
    visualSignature: ['قزم', 'وجه بشع', 'لسان خارج', 'ريش على الرأس'],
    disambiguation: 'لو قزم بلسان خارج = بس',
    confidence: 'high',
    location: 'متاحف عالمية',
    era: 'منتشر في كل العصور',
    material: 'برونز / عاج',
    story: 'إله الحماية والولادة والمرح. الإله الوحيد الذي يظهر بوجه كامل.',
    sources: ['British Museum']
  },

  // === القطع الجنائزية ===
  {
    id: 'canopic-jars',
    nameAr: 'الأواني الكانوبية',
    nameEn: 'Canopic Jars',
    visualSignature: ['4 أواني', 'أغطية: إنسان، قرد، صقر، ابن آوى'],
    disambiguation: 'لو 4 أواني بأغطية رؤوس مختلفة = كانوبية',
    confidence: 'high',
    location: 'المتحف المصري / متاحف عالمية',
    era: 'منتشر من الدولة القديمة',
    material: 'حجر جيري / ألباستر / فخار',
    story: 'تحفظ أعضاء المتوفى الأربعة: الكبد، الرئة، المعدة، الأمعاء.',
    sources: ['egyptianmuseum.gov.eg']
  },
  {
    id: 'sarcophagus',
    nameAr: 'التابوت',
    nameEn: 'Sarcophagus',
    visualSignature: ['صندوق طويل', 'غطاء برأس آدمي', 'نقوش هيروغليفية', 'ألوان زاهية'],
    disambiguation: 'لو صندوق بغطاء آدمي ملون = تابوت',
    confidence: 'high',
    location: 'المتحف المصري الكبير',
    era: 'منتشر في كل العصور',
    material: 'خشب ملون / حجر',
    story: 'يوضع فيه المومياء. مغطى بنصوص كتاب الموتى وتمائم الحماية.',
    sources: ['Grand Egyptian Museum']
  },
  {
    id: 'ushabti',
    nameAr: 'تمائم أوشابتي',
    nameEn: 'Ushabti Figures',
    visualSignature: ['تماثيل صغيرة', 'مومياء مصغرة', 'أدوات زراعية', 'أخضر/أزرق'],
    disambiguation: 'لو تماثيل صغيرة مومياء الشكل = أوشابتي',
    confidence: 'high',
    location: 'متاحف عالمية',
    era: 'الدولة الحديثة',
    material: 'خزف / حجر / خشب',
    story: 'خدام المتوفى في الآخرة. توت عنخ آمون كان معه 413 أوشابتي.',
    sources: ['British Museum']
  },
  {
    id: 'mummy',
    nameAr: 'المومياء',
    nameEn: 'Mummy',
    visualSignature: ['جسم ملفوف', 'لفائف كتانية', 'أحياناً قناع', 'وضع مستلقٍ'],
    disambiguation: 'لو جسم ملفوف بلفائف = مومياء',
    confidence: 'high',
    location: 'المتحف المصري / متاحف عالمية',
    era: 'منتشر في كل العصور',
    material: 'جسم محنط + لفائف كتان',
    story: 'جسم محنط للحفاظ عليه في الآخرة. عملية التحنيط تستغرق 70 يوماً.',
    sources: ['egyptianmuseum.gov.eg']
  },
  {
    id: 'book-of-dead',
    nameAr: 'بردية كتاب الموتى',
    nameEn: 'Book of the Dead',
    visualSignature: ['بردية طويلة', 'نصوص هيروغليفية', 'رسومات ملونة', 'مشاهد دينية'],
    disambiguation: 'لو بردية طويلة بنصوص ورسومات = كتاب الموتى',
    confidence: 'high',
    location: 'المتحف البريطاني / المتحف المصري',
    era: 'الدولة الحديثة',
    material: 'بردي',
    story: 'دليل المتوفى في الآخرة. أشهرها بردية آني.',
    sources: ['British Museum - Papyrus of Ani']
  },

  // === المعابد والمسلات ===
  {
    id: 'obelisk',
    nameAr: 'المسلة',
    nameEn: 'Obelisk',
    visualSignature: ['حجر طويل', 'رباعي الأضلاع', 'قمة هرمية', 'نقوش عمودية'],
    disambiguation: 'لو حجر طويل مدبب من فوق = مسلة (مش عمود معبد)',
    confidence: 'high',
    location: 'الكرنك / الأقصر / القاهرة',
    era: 'الدولة الحديثة',
    material: 'جرانيت أحمر من أسوان',
    story: 'ترمز لأشعة الشمس المصلبة. مكرسة للإله رع.',
    sources: ['Luxor Temple', 'Karnak']
  },
  {
    id: 'karnak',
    nameAr: 'معبد الكرنك',
    nameEn: 'Karnak Temple',
    visualSignature: ['أعمدة ضخمة', 'قاعة عظيمة', 'نقوش هيروغليفية', 'مساحة واسعة'],
    disambiguation: 'لو قاعة بأعمدة ضخمة جداً = الكرنك',
    confidence: 'high',
    location: 'الأقصر، مصر',
    era: 'من الدولة الوسطى فصاعداً',
    material: 'حجر رملي',
    story: 'أكبر مجمع معابد في العالم القديم. القاعة العظيمة بها 134 عموداً.',
    sources: ['Karnak Temple Complex']
  },
  {
    id: 'abu-simbel',
    nameAr: 'معبد أبو سمبل',
    nameEn: 'Abu Simbel Temple',
    visualSignature: ['4 تماثيل ضخمة جالسة', 'منحوت في الصخر', 'رمسيس الثاني'],
    disambiguation: 'لو 4 تماثيل ضخمة جالسة منحوتة في جبل = أبو سمبل',
    confidence: 'high',
    location: 'أسوان، مصر',
    era: 'الأسرة 19 (~1265 ق.م)',
    material: 'صخر رملي',
    story: 'بناه رمسيس الثاني. نُقل بالكامل عام 1968 لتجنب غرقه ببحيرة ناصر.',
    sources: ['UNESCO', 'Abu Simbel temples']
  },
  {
    id: 'luxor-temple',
    nameAr: 'معبد الأقصر',
    nameEn: 'Luxor Temple',
    visualSignature: ['أعمدة', 'صرح كبير', 'تمثالان جالسان', 'مسلة'],
    disambiguation: 'لو معبد بتمثالين جالسين ومسلة = الأقصر',
    confidence: 'medium',
    location: 'الأقصر، مصر',
    era: 'الأسرة 18-19',
    material: 'حجر رملي',
    story: 'بناه أمنحوتب الثالث ورمسيس الثاني. مركز مهرجان أوبت السنوي.',
    sources: ['Luxor Temple']
  },
  {
    id: 'hatshepsut-temple',
    nameAr: 'معبد حتشبسوت (الدير البحري)',
    nameEn: 'Hatshepsut Temple (Deir el-Bahari)',
    visualSignature: ['3 مدرجات', 'أعمدة', 'مبني في جبل', 'مصاعد'],
    disambiguation: 'لو معبد بـ 3 مدرجات في جبل = الدير البحري',
    confidence: 'high',
    location: 'البر الغربي، الأقصر',
    era: 'الأسرة 18 (~1479 ق.م)',
    material: 'حجر جيري',
    story: 'صممه المهندس سننموت. تحفة معمارية فريدة.',
    sources: ['Deir el-Bahari']
  },

  // === الأدوات والحلي ===
  {
    id: 'usekh-collar',
    nameAr: 'قلادة وسخ',
    nameEn: 'Usekh Collar',
    visualSignature: ['قلادة عريضة', 'خرز متراكب', 'تغطي الكتفين', 'رؤوس صقور'],
    disambiguation: 'لو قلادة عريضة تغطي الكتفين = وسخ',
    confidence: 'high',
    location: 'المتحف المصري',
    era: 'منتشر في كل العصور',
    material: 'ذهب / خرز / فيروز',
    story: 'أشهر الحلي الفرعونية. ترمز للحماية والمكانة.',
    sources: ['egyptianmuseum.gov.eg']
  },
  {
    id: 'scarab',
    nameAr: 'الجعران (السكاراب)',
    nameEn: 'Scarab',
    visualSignature: ['خنفساء', 'حجر أخضر', 'منقوش من تحت'],
    disambiguation: 'لو خنفساء صغيرة منحوتة = سكاراب',
    confidence: 'high',
    location: 'متاحف عالمية',
    era: 'منتشر في كل العصور',
    material: 'حجر أخضر / خزف / ذهب',
    story: 'يرمز للتجديد والشمس. الإله خبري يدفع الشمس كل صباح.',
    sources: ['Gardiner']
  },
  {
    id: 'ankh',
    nameAr: 'عنخ',
    nameEn: 'Ankh',
    visualSignature: ['صليب بحلقة', 'يمسكه إله أو فرعون'],
    disambiguation: 'لو صليب بحلقة في الأعلى = عنخ',
    confidence: 'high',
    location: 'منتشر في كل النقوش',
    era: 'منتشر في كل العصور',
    material: 'ذهب / حجر',
    story: 'رمز الحياة الأبدية. يحمله الآلهة ويقدمونه للفراعنة.',
    sources: ['Gardiner']
  },
  {
    id: 'eye-of-horus',
    nameAr: 'عين حورس (ودجات)',
    nameEn: 'Eye of Horus (Wedjat)',
    visualSignature: ['عين آدمية', 'خطوط تحتها', 'ذيل صقر'],
    disambiguation: 'لو عين بخطوط تحتها = عين حورس',
    confidence: 'high',
    location: 'منتشر في كل النقوش',
    era: 'منتشر في كل العصور',
    material: 'تمائم / نقوش',
    story: 'رمز الحماية والشفاء. حورس فقد عينه في معركة مع ست ثم استعادها.',
    sources: ['Gardiner']
  },

  // === القطع الفريدة ===
  {
    id: 'rosetta-stone',
    nameAr: 'حجر رشيد',
    nameEn: 'Rosetta Stone',
    visualSignature: ['لوح أسود', '3 أشرطة نصية', 'حافة مكسورة'],
    disambiguation: 'لو لوح أسود بـ 3 نصوص = حجر رشيد',
    confidence: 'high',
    location: 'المتحف البريطاني، لندن',
    era: '196 ق.م',
    material: 'حجر جرانوديوريت',
    story: 'مفتاح فك الهيروغليفي. نفس النص بـ 3 لغات. فكّه شامبليون عام 1822.',
    sources: ['British Museum']
  },
  {
    id: 'narmer-palette',
    nameAr: 'لوحة نارمر',
    nameEn: 'Narmer Palette',
    visualSignature: ['لوح مسطح', 'نقوش بارزة', 'ثورين', 'تاج مزدوج'],
    disambiguation: 'لو لوح مسطح بنقوش بارزة + ثورين = لوحة نارمر',
    confidence: 'high',
    location: 'المتحف المصري، القاهرة',
    era: '~3100 ق.م',
    material: 'حجر سليت',
    story: 'أقدم وثيقة تاريخية. توثق توحيد مصر العليا والسفلى.',
    sources: ['egyptianmuseum.gov.eg']
  },
  {
    id: 'seated-scribe',
    nameAr: 'الكاتب الجالس',
    nameEn: 'Seated Scribe',
    visualSignature: ['جالس قرفصاء', 'لفافة بردية', 'عيون كريستال', 'ثوب أبيض'],
    disambiguation: 'لو جالس ماسك بردية بعيون كريستال = الكاتب الجالس',
    confidence: 'high',
    location: 'المتحف المصري / متحف اللوفر',
    era: 'الأسرة 4-5',
    material: 'حجر جيري ملون',
    story: 'من أشهر تماثيل الدولة القديمة. العيون من كريستال الصخر.',
    sources: ['Louvre', 'egyptianmuseum.gov.eg']
  },
  {
    id: 'sphinx',
    nameAr: 'أبو الهول',
    nameEn: 'Great Sphinx',
    visualSignature: ['جسم أسد', 'رأس إنسان', 'تآكل الأنف', 'ضخم جداً'],
    disambiguation: 'لو جسم أسد برأس إنسان = أبو الهول',
    confidence: 'high',
    location: 'الجيزة، مصر',
    era: 'الأسرة 4 (~2500 ق.م)',
    material: 'حجر جيري',
    story: 'حارس الأهرامات. طوله 73 متر وارتفاعه 20 متر.',
    sources: ['Giza Plateau']
  },
  {
    id: 'pyramids',
    nameAr: 'أهرامات الجيزة',
    nameEn: 'Pyramids of Giza',
    visualSignature: ['3 أهرامات', 'مربعة القاعدة', 'حجر ضخم', 'صحراء'],
    disambiguation: 'لو 3 أهرامات كبيرة = أهرامات الجيزة',
    confidence: 'high',
    location: 'الجيزة، مصر',
    era: 'الأسرة 4 (~2580-2510 ق.م)',
    material: 'حجر جيري / جرانيت',
    story: 'العجيبة الوحيدة الباقية من عجائب الدنيا السبع القديمة.',
    sources: ['Giza Plateau', 'UNESCO']
  },
  {
    id: 'golden-throne',
    nameAr: 'العرش الذهبي لتوت عنخ آمون',
    nameEn: 'Golden Throne of Tutankhamun',
    visualSignature: ['عرش ذهبي', 'نقوش ملونة', 'أرجل على شكل أسود', 'مسند ذراعين'],
    disambiguation: 'لو عرش ذهبي بنقوش ملونة = عرش توت عنخ آمون',
    confidence: 'high',
    location: 'المتحف المصري الكبير',
    era: 'الأسرة 18',
    material: 'خشب مذهب',
    story: 'من أجمل قطع توت عنخ آمون. يصور الملك وزوجته عنخ إسن آمون.',
    sources: ['Grand Egyptian Museum']
  },
  {
    id: 'nemes-headdress',
    nameAr: 'غطاء الرأس نمس',
    nameEn: 'Nemes Headdress',
    visualSignature: ['غطاء مخطط', 'أزرق وذهبي', 'يغطي الكتفين', 'كوبرا أمامية'],
    disambiguation: 'لو غطاء مخطط أزرق/ذهبي = نمس',
    confidence: 'high',
    location: 'منتشر في التماثيل الملكية',
    era: 'منتشر في كل العصور',
    material: 'قماش / ذهب',
    story: 'التاج الملكي الأشهر. يرتديه الفراعنة في التماثيل والنقوش.',
    sources: ['Gardiner']
  },
  {
    id: 'double-crown',
    nameAr: 'التاج المزدوج (بسكنت)',
    nameEn: 'Pschent (Double Crown)',
    visualSignature: ['تاج أحمر + أبيض متداخلين', 'كوبرا + نسر'],
    disambiguation: 'لو تاج أحمر وأبيض معاً = التاج المزدوج',
    confidence: 'high',
    location: 'منتشر في النقوش',
    era: 'من توحيد مصر (~3100 ق.م)',
    material: 'قماش / ذهب',
    story: 'يرمز لتوحيد مصر العليا (الأبيض) والسفلى (الأحمر).',
    sources: ['Gardiner']
  },
  {
    id: 'crook-flail',
    nameAr: 'الصولجان والمذبة',
    nameEn: 'Crook and Flail',
    visualSignature: ['عصا معقوفة + مذبة', 'يمسكهما فرعون متقاطعتين'],
    disambiguation: 'لو فرعون ماسك عصا معقوفة ومذبة = رموز الملكية',
    confidence: 'high',
    location: 'منتشر في التماثيل الملكية',
    era: 'منتشر في كل العصور',
    material: 'ذهب / خشب',
    story: 'الصولجان يرمز للرعاية، والمذبة ترمز للسلطة.',
    sources: ['Gardiner']
  },
  {
    id: 'djed-pillar',
    nameAr: 'عمود جد',
    nameEn: 'Djed Pillar',
    visualSignature: ['عمود', 'أذرع أفقية متوازية', 'ملون'],
    disambiguation: 'لو عمود بأذرع أفقية = عمود جد',
    confidence: 'high',
    location: 'منتشر في النقوش',
    era: 'منتشر في كل العصور',
    material: 'نقوش / تمائم',
    story: 'يرمز للاستقرار والثبات. يمثل العمود الفقري لأوزوريس.',
    sources: ['Gardiner']
  },
  {
    id: 'was-scepter',
    nameAr: 'صولجان واس',
    nameEn: 'Was Scepter',
    visualSignature: ['عصا طويلة', 'رأس على شكل حيوان', 'قاعدة متشعبة'],
    disambiguation: 'لو عصا برأس حيوان وقاعدة متشعبة = واس',
    confidence: 'medium',
    location: 'منتشر في النقوش',
    era: 'منتشر في كل العصور',
    material: 'نقوش / خشب',
    story: 'يرمز للسلطة والقوة. يحمله الآلهة والفراعنة.',
    sources: ['Gardiner']
  },
  {
    id: 'papyrus-scroll',
    nameAr: 'لفافة البردي',
    nameEn: 'Papyrus Scroll',
    visualSignature: ['لفافة', 'نصوص', 'رسومات', 'ورق بيج'],
    disambiguation: 'لو لفافة بنصوص ورسومات = بردية',
    confidence: 'high',
    location: 'متاحف عالمية',
    era: 'منتشر في كل العصور',
    material: 'بردي',
    story: 'الورق الأول في التاريخ. صُنع من نبات البردي.',
    sources: ['British Museum']
  },
  {
    id: 'heart-scarab',
    nameAr: 'جعران القلب',
    nameEn: 'Heart Scarab',
    visualSignature: ['سكاراب كبير', 'منقوش', 'يوضع على الصدر'],
    disambiguation: 'لو سكاراب كبير منقوش = جعران القلب',
    confidence: 'medium',
    location: 'المتحف المصري',
    era: 'الدولة الحديثة',
    material: 'حجر أخضر',
    story: 'يوضع على قلب المومياء. عليه تعويذة تمنع القلب من الشهادة ضد المتوفى.',
    sources: ['Book of the Dead - Spell 30B']
  },
  {
    id: 'canopic-chest',
    nameAr: 'صندوق الأواني الكانوبية',
    nameEn: 'Canopic Chest',
    visualSignature: ['صندوق', '4 تجاويف', 'أغطية رؤوس', 'نقوش'],
    disambiguation: 'لو صندوق فيه 4 تجاويف بأغطية = صندوق كانوبي',
    confidence: 'high',
    location: 'المتحف المصري',
    era: 'الدولة الحديثة',
    material: 'ألباستر / خشب مذهب',
    story: 'يحمي الأواني الكانوبية الأربعة.',
    sources: ['egyptianmuseum.gov.eg']
  },
  {
    id: 'theban-triad-amulet',
    nameAr: 'تميمة ثلاثية للثالوث الطيبي',
    nameEn: 'Theban Triad Amulet',
    visualSignature: [
      'ثلاثة تماثيل صغيرة مذهبة',
      'تميمة تضم ثلاثة آلهة',
      'قاعدة عرض زرقاء',
      'ثالوث طيبة',
      'Theban Triad',
      'Amun Mut Khonsu',
    ],
    disambiguation: 'تذكر وزارة السياحة والآثار تميمة ذهبية صغيرة لآمون وموت وخونسو عُثر عليها في الكرنك. القاعدة الزرقاء أو وجود ثلاثة تماثيل وحدهما لا يثبتان أن الصورة للقطعة نفسها.',
    confidence: 'medium',
    location: 'اكتُشفت في القطاع الشمالي الغربي بمعابد الكرنك؛ وذكرت الوزارة أنها ستُعرض بمتحف الأقصر.',
    era: 'بداية الأسرة السادسة والعشرين (وفق خبر الوزارة)',
    material: 'ذهب؛ يصف الخبر القطعة بأنها تميمة ذهبية صغيرة ولا يحدد مادة قاعدة العرض.',
    story: 'ضمن مجموعة حُلي عُثر عليها في معابد الكرنك، ذكر خبر وزارة السياحة والآثار تميمة ثلاثية صغيرة للآلهة آمون وموت وخونسو. لا يثبت المصدر وحده أن كل صورة لثلاثة تماثيل مذهبة تمثل هذه القطعة بعينها.',
    sources: ['https://egymonuments.gov.eg/ar/news/discovering-a-group-of-rings-amulets-and-gold-jewelry-from-the-26th-dynasty-in-karnak-temples/']
  }
];

// ============================================================
// الجزء الثاني: ماسح الهيروغليفي (22 رمز + 14 مشهد)
// ============================================================

export const COMMON_SYMBOLS: HieroglyphSymbol[] = [
  {
    id: 'ankh',
    nameAr: 'عنخ',
    nameEn: 'Ankh',
    visualSignature: ['صليب بحلقة', 'يمسكه إله', 'يمسكه فرعون'],
    meaning: 'الحياة الأبدية',
    context: 'يحمله الآلهة والفراعنة في النقوش',
    story: 'من أقدم الرموز المصرية. يرمز للحياة التي لا تنتهي. استخدمه الأقباط كأساس للصليب القبطي.',
    associatedWith: 'كل الآلهة المصرية',
    sources: ['Gardiner Egyptian Grammar', 'Metropolitan Museum']
  },
  {
    id: 'wedjat',
    nameAr: 'عين حورس (ودجات)',
    nameEn: 'Eye of Horus (Wedjat)',
    visualSignature: ['عين آدمية', 'خطوط تحتها', 'ذيل صقر'],
    meaning: 'الحماية، الصحة، الشفاء، السلامة',
    context: 'تعويذة وقائية على التوابيت والتمائم',
    story: 'حورس فقد عينه في معركة مع ست ثم استعادها بمساعدة تحوت.',
    associatedWith: 'حورس، تحوت',
    sources: ['Gardiner', 'British Museum']
  },
  {
    id: 'scarab',
    nameAr: 'سكاراب (الجعران)',
    nameEn: 'Scarab',
    visualSignature: ['خنفساء', 'حجر أخضر', 'منقوش'],
    meaning: 'التجديد، الولادة الجديدة، الشمس',
    context: 'تمائم، خواتم، زخارف',
    story: 'يرمز للإله خبري الذي يدفع الشمس كل صباح.',
    associatedWith: 'خبري، رع',
    sources: ['Gardiner', 'egyptianmuseum.gov.eg']
  },
  {
    id: 'uraeus',
    nameAr: 'أوريوس (الكوبرا)',
    nameEn: 'Uraeus',
    visualSignature: ['كوبرا منتصبة', 'على جبهة التاج'],
    meaning: 'الحماية الملكية، الغضب الإلهي',
    context: 'على جبهة تيجان الفراعنة',
    story: 'الكوبرا المقدسة التي تحمي الفرعون من أعدائه.',
    associatedWith: 'واجيت، الفراعنة',
    sources: ['Gardiner']
  },
  {
    id: 'maat-feather',
    nameAr: 'ريشة ماعت',
    nameEn: 'Feather of Maat',
    visualSignature: ['ريشة نعامة', 'في ميزان'],
    meaning: 'الحق، العدل، التوازن',
    context: 'مشهد وزن القلب',
    story: 'في الآخرة، يُوزن قلب المتوفى مقابل ريشة ماعت.',
    associatedWith: 'ماعت، أوزوريس',
    sources: ['Book of the Dead']
  },
  {
    id: 'sun-disk',
    nameAr: 'قرص الشمس (آتون/رع)',
    nameEn: 'Sun Disk (Aten/Ra)',
    visualSignature: ['دائرة', 'أشعة', 'أحياناً بأيدي'],
    meaning: 'الإله رع أو آتون',
    context: 'النقوش الدينية',
    story: 'رع إله الشمس الرئيسي. آتون قرص الشمس الذي عبده إخناتون.',
    associatedWith: 'رع، آتون، إخناتون',
    sources: ['Gardiner', 'Amarna Project']
  },
  {
    id: 'horus-falcon',
    nameAr: 'حورس (الصقر)',
    nameEn: 'Horus (Falcon)',
    visualSignature: ['صقر', 'منقار قصير معقوف', 'تاج مزدوج'],
    meaning: 'إله السماء والملكية',
    context: 'حامي الفراعنة',
    story: 'ابن إيزيس وأوزوريس. انتقم لأبيه من ست.',
    associatedWith: 'الفراعنة، إيزيس',
    sources: ['Gardiner', 'Edfu Temple']
  },
  {
    id: 'thoth-ibis',
    nameAr: 'تحوت (أبو منجل)',
    nameEn: 'Thoth (Ibis)',
    visualSignature: ['أبو منجل', 'منقار طويل منحني', 'هلال قمر'],
    meaning: 'إله الحكمة والكتابة والقمر',
    context: 'كاتب الآلهة',
    story: 'اخترع الكتابة الهيروغليفية. يسجل نتائج وزن القلب.',
    associatedWith: 'القمر، الكتابة',
    sources: ['Gardiner', 'British Museum']
  },
  {
    id: 'isis-wings',
    nameAr: 'إيزيس (بالجناحين)',
    nameEn: 'Isis (with Wings)',
    visualSignature: ['امرأة', 'جناحين مفرودين', 'عرش على الرأس'],
    meaning: 'إلهة السحر والحماية والأمومة',
    context: 'التوابيت، جدران المقابر',
    story: 'جمعت أشلاء أوزوريس وأنجبت حورس.',
    associatedWith: 'أوزوريس، حورس',
    sources: ['Philae Temple', 'Gardiner']
  },
  {
    id: 'anubis-jackal',
    nameAr: 'أنوبيس',
    nameEn: 'Anubis',
    visualSignature: ['رأس ابن آوى', 'أسود', 'جسم إنسان'],
    meaning: 'إله التحنيط وحارس المقابر',
    context: 'مشاهد التحنيط',
    story: 'يرشد أرواح الموتى للآخرة. يشرف على وزن القلب.',
    associatedWith: 'التحنيط، المقابر',
    sources: ['Gardiner', 'egyptianmuseum.gov.eg']
  },
  {
    id: 'djed',
    nameAr: 'عمود جد',
    nameEn: 'Djed Pillar',
    visualSignature: ['عمود', 'أذرع أفقية متوازية'],
    meaning: 'الاستقرار والثبات',
    context: 'النقوش الدينية',
    story: 'يمثل العمود الفقري لأوزوريس.',
    associatedWith: 'أوزوريس',
    sources: ['Gardiner']
  },
  {
    id: 'was-scepter',
    nameAr: 'صولجان واس',
    nameEn: 'Was Scepter',
    visualSignature: ['عصا طويلة', 'رأس حيوان', 'قاعدة متشعبة'],
    meaning: 'السلطة والقوة',
    context: 'يمسكه الآلهة والفراعنة',
    story: 'يرمز للسلطة الإلهية.',
    associatedWith: 'السلطة الملكية',
    sources: ['Gardiner']
  },
  {
    id: 'tyet',
    nameAr: 'عقدة إيزيس (تيت)',
    nameEn: 'Tyet (Knot of Isis)',
    visualSignature: ['عقدة', 'تشبه عنخ لكن ذراعاها متدليان'],
    meaning: 'حماية إيزيس',
    context: 'تمائم على المومياوات',
    story: 'يرمز لحماية إيزيس. يُصنع من حجر أحمر.',
    associatedWith: 'إيزيس',
    sources: ['Book of the Dead']
  },
  {
    id: 'shen-ring',
    nameAr: 'حلقة شن',
    nameEn: 'Shen Ring',
    visualSignature: ['دائرة', 'خط في النهاية', 'حلقة مغلقة'],
    meaning: 'الأبدية والحماية',
    context: 'تحت مخالب الصقر',
    story: 'ترمز للأبدية لأن الدائرة لا بداية ولا نهاية لها.',
    associatedWith: 'الأبدية',
    sources: ['Gardiner']
  },
  {
    id: 'lotus',
    nameAr: 'زهرة اللوتس',
    nameEn: 'Lotus Flower',
    visualSignature: ['زهرة', 'بتلات', 'ساق طويل'],
    meaning: 'الولادة الجديدة، الشمس، مصر العليا',
    context: 'النقوش الدينية',
    story: 'تفتح في الصباح وتغلق في المساء، ترمز للشمس والبعث.',
    associatedWith: 'الشمس، نيفرتوم',
    sources: ['Gardiner']
  },
  {
    id: 'papyrus-plant',
    nameAr: 'نبات البردي',
    nameEn: 'Papyrus Plant',
    visualSignature: ['ساق', 'رأس مثل المظلة', 'أخضر'],
    meaning: 'مصر السفلى، الكتابة',
    context: 'النقوش',
    story: 'منه صُنع الورق الأول في التاريخ.',
    associatedWith: 'مصر السفلى',
    sources: ['Gardiner']
  },
  {
    id: 'double-crown',
    nameAr: 'التاج المزدوج',
    nameEn: 'Pschent',
    visualSignature: ['تاج أحمر وأبيض', 'كوبرا', 'نسر'],
    meaning: 'توحيد مصر',
    context: 'على رأس الفرعون',
    story: 'يجمع التاج الأبيض (مصر العليا) والأحمر (مصر السفلى).',
    associatedWith: 'الفراعنة',
    sources: ['Gardiner', 'Narmer Palette']
  },
  {
    id: 'nemes',
    nameAr: 'غطاء نمس',
    nameEn: 'Nemes Headdress',
    visualSignature: ['مخطط', 'أزرق وذهبي', 'يغطي الكتفين'],
    meaning: 'السلطة الملكية',
    context: 'على رأس الفرعون',
    story: 'التاج الأشهر في مصر القديمة.',
    associatedWith: 'الفراعنة',
    sources: ['Gardiner']
  },
  {
    id: 'atef-crown',
    nameAr: 'تاج أتيّف',
    nameEn: 'Atef Crown',
    visualSignature: ['تاج أبيض', 'ريشتان', 'قرون كبش'],
    meaning: 'أوزوريس',
    context: 'على رأس أوزوريس',
    story: 'تاج أوزوريس الخاص.',
    associatedWith: 'أوزوريس',
    sources: ['Gardiner']
  },
  {
    id: 'hedjet',
    nameAr: 'التاج الأبيض',
    nameEn: 'Hedjet (White Crown)',
    visualSignature: ['تاج أبيض طويل', 'شكل البولينج'],
    meaning: 'مصر العليا',
    context: 'على رأس فرعون مصر العليا',
    story: 'يرمز لمصر العليا (الجنوب).',
    associatedWith: 'مصر العليا',
    sources: ['Gardiner']
  },
  {
    id: 'deshret',
    nameAr: 'التاج الأحمر',
    nameEn: 'Deshret (Red Crown)',
    visualSignature: ['تاج أحمر', 'بروز أمامي مرتفع'],
    meaning: 'مصر السفلى',
    context: 'على رأس فرعون مصر السفلى',
    story: 'يرمز لمصر السفلى (الدلتا).',
    associatedWith: 'مصر السفلى',
    sources: ['Gardiner']
  }
];

export const FAMOUS_SCENES: FamousScene[] = [
  {
    id: 'smiting-enemies',
    nameAr: 'مشهد ضرب الأعداء',
    nameEn: 'Smiting the Enemies',
    visualDescription: 'فرعون يمسك فأس ويضرب عدو ممسكاً به من شعره',
    meaning: 'انتصار ماعت (النظام) على إيسفت (الفوضى)',
    context: 'واجهات المعابد (الصرح الأول)',
    story: 'من أقدم المشاهد في الفن المصري. يظهر الفرعون كحامي لمصر.',
    examples: 'معبد إدفو، الكرنك، لوحة نارمر',
    sources: ['Gardiner', 'Edfu Temple']
  },
  {
    id: 'weighing-heart',
    nameAr: 'مشهد وزن القلب',
    nameEn: 'Weighing of the Heart',
    visualDescription: 'ميزان، قلب على كفة، ريشة ماعت على الكفة الأخرى، تحوت يسجل، أوزوريس جالس',
    meaning: 'محاكمة المتوفى في الآخرة',
    context: 'كتاب الموتى، البرديات الجنائزية',
    story: 'القلب يُوزن مقابل ريشة ماعت. إذا كان أخف، يدخل المتوفى الجنة.',
    examples: 'بردية آني (المتحف البريطاني)',
    sources: ['Book of the Dead', 'British Museum']
  },
  {
    id: 'offering-scene',
    nameAr: 'مشهد تقديم القرابين',
    nameEn: 'Offering Scene',
    visualDescription: 'شخص يقدم طعام/شراب/زهور أمام معبود جالس، مائدة قرابين',
    meaning: 'ضمان استمرار حياة المتوفى في الآخرة',
    context: 'المقابر (خاصة الدولة الحديثة)',
    story: 'القرابين تُقدَّم للآلهة والمتوفين.',
    examples: 'مقبرة نفرتاري، مقبرة سننجم',
    sources: ['QV66 Nefertari', 'TT1 Sennedjem']
  },
  {
    id: 'daily-life',
    nameAr: 'مشهد الحياة اليومية',
    nameEn: 'Daily Life',
    visualDescription: 'فلاحون يحرثون، صيادون يصطادون، حرفيون يصنعون',
    meaning: 'ضمان استمرار الحياة في الآخرة',
    context: 'مقابر النبلاء (سقارة، الأقصر)',
    story: 'توثق الحياة اليومية في مصر القديمة.',
    examples: 'مقبرة نبامون (المتحف البريطاني)',
    sources: ['British Museum - Nebamun']
  },
  {
    id: 'solar-journey',
    nameAr: 'رحلة الشمس',
    nameEn: 'Solar Journey',
    visualDescription: 'مركب/سفينة كبيرة، إله الشمس بداخلها، أحياناً ثعبان أبوفيس',
    meaning: 'رحلة رع اليومية عبر السماء والعالم السفلي',
    context: 'مقابر وادي الملوك',
    story: 'رع يسافر في مركبين: مركبة النهار ومركبة الليل.',
    examples: 'مقبرة رمسيس السادس',
    sources: ['Book of the Dead', 'KV9']
  },
  {
    id: 'coronation',
    nameAr: 'مشهد التتويج الإلهي',
    nameEn: 'Coronation',
    visualDescription: 'ملك راكع أمام إله، الإله يضع التاج أو يمنحه عنخ',
    meaning: 'شرعية الملك من الآلهة',
    context: 'معبد الأقصر، الكرنك',
    story: 'الملك يتلقى الشرعية من الآلهة.',
    examples: 'معبد الأقصر (رمسيس الثاني)',
    sources: ['Luxor Temple']
  },
  {
    id: 'divine-embrace',
    nameAr: 'مشهد الاحتضان الإلهي',
    nameEn: 'Divine Embrace',
    visualDescription: 'إلهة (إيزيس/نفتيس/حتحور) تحتضن المتوفى بجناحيها',
    meaning: 'الحماية الإلهية، الولادة الجديدة',
    context: 'التوابيت، جدران المقابر',
    story: 'الإلهة تحمي المتوفى بجناحيها كأم تحمي طفلها.',
    examples: 'تابوت توت عنخ آمون',
    sources: ['egyptianmuseum.gov.eg']
  },
  {
    id: 'divine-nursing',
    nameAr: 'مشهد الرضاعة الإلهية',
    nameEn: 'Divine Nursing',
    visualDescription: 'ملك طفل يرضع من إلهة (حتحور/إيزيس)',
    meaning: 'الملك كابن للآلهة',
    context: 'معبد حتشبسوت بالدير البحري',
    story: 'يُظهر الملك كطفل ترضعه إلهة.',
    examples: 'معبد الدير البحري',
    sources: ['Deir el-Bahari']
  },
  {
    id: 'sun-worship',
    nameAr: 'مشهد عبادة آتون',
    nameEn: 'Sun Worship',
    visualDescription: 'أشخاص راكعون أمام قرص الشمس بأشعة تنتهي بأيدي تحمل عنخ',
    meaning: 'عبادة آتون في عهد إخناتون',
    context: 'تل العمارنة',
    story: 'إخناتون عبد آتون كإله واحد.',
    examples: 'مقابر تل العمارنة',
    sources: ['Amarna Project']
  },
  {
    id: 'fowling-marshes',
    nameAr: 'مشهد الصيد في المستنقعات',
    nameEn: 'Fowling in the Marshes',
    visualDescription: 'رجل في قارب يرمي عصي للطيور، قط بجانبه، مستنقع',
    meaning: 'انتصار النظام على الفوضى، الخصوبة',
    context: 'مقابر النبلاء',
    story: 'الصيد في المستنقعات يرمز لانتصار النظام على الفوضى.',
    examples: 'مقبرة نبامون',
    sources: ['British Museum - Nebamun']
  },
  {
    id: 'dance-music',
    nameAr: 'مشهد الرقص والموسيقى',
    nameEn: 'Dance and Music',
    visualDescription: 'راقصات، عازفات (قيثارة، ناي، طبول)',
    meaning: 'الاحتفال الديني، متعة الآخرة',
    context: 'مقبرة ناخت',
    story: 'الموسيقى والرقص جزء من الطقوس الدينية.',
    examples: 'مقبرة ناخت (TT52)',
    sources: ['TT52 Nakht']
  },
  {
    id: 'mummification',
    nameAr: 'مشهد التحنيط',
    nameEn: 'Mummification Rituals',
    visualDescription: 'كهنة بقناع ابن آوى (أنوبيس) يعملون على مومياء',
    meaning: 'تحضير المتوفى للآخرة',
    context: 'ورش التحنيط، جدران المقابر',
    story: 'عملية التحنيط تستغرق 70 يوماً.',
    examples: 'مقبرة دجيهوتي',
    sources: ['egyptianmuseum.gov.eg']
  },
  {
    id: 'opening-mouth',
    nameAr: 'طقس فتح الفم',
    nameEn: 'Opening of the Mouth',
    visualDescription: 'كاهن يلمس فم المومياء/التمثال بأداة خاصة',
    meaning: 'إعادة الحواس للمتوفى في الآخرة',
    context: 'أمام المقبرة',
    story: 'آخر طقس جنائزي.',
    examples: 'مقابر وادي الملوك',
    sources: ['Book of the Dead']
  },
  {
    id: 'barque-procession',
    nameAr: 'موكب المركب المقدس',
    nameEn: 'Sacred Barque Procession',
    visualDescription: 'مركب مقدس محمول على أكتاف الكهنة',
    meaning: 'نقل تمثال الإله في الموكب',
    context: 'المعابد',
    story: 'تمثال الإله يُنقل في مركب مقدس خلال المهرجانات.',
    examples: 'الكرنك، الأقصر',
    sources: ['Karnak', 'Luxor Temple']
  }
];

// ============================================================
// دوال المطابقة المحلية
// ============================================================

export function matchArtifactBySignature(keywords: string): ProtectedArtifact | null {
  const keywordsLower = keywords.toLowerCase();

  for (const artifact of PROTECTED_ARTIFACTS) {
    const matchCount = artifact.visualSignature.filter(sig =>
      keywordsLower.includes(sig.toLowerCase())
    ).length;

    if (matchCount >= 2) {
      return artifact;
    }
  }

  return null;
}

export function matchSymbolBySignature(keywords: string): HieroglyphSymbol | null {
  const keywordsLower = keywords.toLowerCase();

  for (const symbol of COMMON_SYMBOLS) {
    const matchCount = symbol.visualSignature.filter(sig =>
      keywordsLower.includes(sig.toLowerCase())
    ).length;

    if (matchCount >= 1) {
      return symbol;
    }
  }

  return null;
}

export function matchSceneByDescription(keywords: string): FamousScene | null {
  const keywordsLower = keywords.toLowerCase();

  for (const scene of FAMOUS_SCENES) {
    const descWords = scene.visualDescription.toLowerCase().split(' ');
    const matchCount = descWords.filter(w => keywordsLower.includes(w)).length;

    if (matchCount >= 2) {
      return scene;
    }
  }

  return null;
}
