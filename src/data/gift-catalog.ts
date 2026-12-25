export type GiftLanguage = "ar" | "en" | "es" | "fr" | "de" | "it" | "zh" | "ja" | "ko" | "ru";

export interface GiftItem {
  id: string;
  name: Record<GiftLanguage, string>;
  category: "jewelry" | "statues" | "papyrus" | "textiles" | "home" | "souvenirs";
  image: string;
  imageSource: string;
  priceEGP_min: number;
  priceEGP_max: number;
  qualityTip: { ar: string; en: string };
  negotiationTip: { ar: string; en: string };
  lastUpdated: string;
}

const commons = (fileName: string) =>
  `https://commons.wikimedia.org/wiki/Special:Redirect/file/${encodeURIComponent(fileName)}`;

export const GIFT_CATALOG: GiftItem[] = [
  {
    id: "scarab-ring", name: { ar: "خاتم جعران", en: "Scarab Ring", es: "Anillo de Escarabajo", fr: "Bague Scarabée", de: "Skarabäus-Ring", it: "Anello Scarabeo", zh: "圣甲虫戒指", ja: "スカラベの指輪", ko: "성전충 반지", ru: "Кольцо скарабея" },
    category: "jewelry", image: commons("Scarab ring MET 26.7.776 bottom.jpg"), imageSource: "Wikimedia Commons - The Metropolitan Museum of Art",
    priceEGP_min: 150, priceEGP_max: 400,
    qualityTip: { ar: "الفضة الأصلية عليها ختم 925، والنحاس يتأكسد بسرعة", en: "Real silver has a 925 stamp; copper oxidizes quickly" },
    negotiationTip: { ar: "ابدأ بحوالي 50% من السعر المعروض", en: "Start at around 50% of the asking price" }, lastUpdated: "2026-12-15",
  },
  {
    id: "ankh-necklace", name: { ar: "قلادة عنخ", en: "Ankh Necklace", es: "Collar Ankh", fr: "Collier Ankh", de: "Ankh-Halskette", it: "Collana Ankh", zh: "安卡项链", ja: "アンクのネックレス", ko: "앙크 목걸이", ru: "Кулон Анх" },
    category: "jewelry", image: commons("Egyptian ankh pendant.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 100, priceEGP_max: 350,
    qualityTip: { ar: "الذهب الحقيقي عليه ختم، والمطلي يتقشر بعد وقت", en: "Real gold has a hallmark; plated jewellery peels" },
    negotiationTip: { ar: "اطلب خصمًا إذا اشتريت قطعتين أو أكثر", en: "Ask for a discount when buying two or more items" }, lastUpdated: "2026-12-15",
  },
  {
    id: "eye-horus-pendant", name: { ar: "قلادة عين حورس", en: "Eye of Horus Pendant", es: "Colgante Ojo de Horus", fr: "Pendentif Œil d'Horus", de: "Horus-Auge-Anhänger", it: "Ciondolo Occhio di Horus", zh: "荷鲁斯之眼吊坠", ja: "ホルスの目のペンダント", ko: "호루스의 눈 펜던트", ru: "Подвеска Глаз Гора" },
    category: "jewelry", image: commons("Eye of Ra pendant.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 120, priceEGP_max: 380,
    qualityTip: { ar: "اللازورد الأصلي أزرق غامق، والمقلد غالبًا أزرق فاتح", en: "Real lapis is dark blue; imitation is usually light blue" },
    negotiationTip: { ar: "قارن بين عدة بائعين؛ البداية المرتفعة شائعة في السوق السياحي", en: "Compare several sellers; tourist-market asking prices are often inflated" }, lastUpdated: "2026-12-15",
  },
  {
    id: "gold-earrings", name: { ar: "أقراط ذهبية", en: "Gold Earrings", es: "Pendientes de Oro", fr: "Boucles d'oreilles en or", de: "Goldene Ohrringe", it: "Orecchini d'oro", zh: "金耳环", ja: "金のイヤリング", ko: "금 귀걸이", ru: "Золотые серьги" },
    category: "jewelry", image: commons("Egyptian gold earrings.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 800, priceEGP_max: 2500,
    qualityTip: { ar: "الذهب عيار 21 شائع في مصر؛ تأكد من الختم والوزن", en: "21-karat gold is common in Egypt; check the stamp and weight" },
    negotiationTip: { ar: "السعر على الذهب أقل مرونة؛ اسأل بوضوح عن المصنعية", en: "Gold prices have limited negotiation; ask clearly about workmanship" }, lastUpdated: "2026-12-15",
  },
  {
    id: "turquoise-bracelet", name: { ar: "إسورة فيروز", en: "Turquoise Bracelet", es: "Pulsera de Turquesa", fr: "Bracelet en turquoise", de: "Türkis-Armband", it: "Bracciale di turchese", zh: "绿松石手链", ja: "ターコイズブレスレット", ko: "터키석 팔찌", ru: "Браслет с бирюзой" },
    category: "jewelry", image: commons("St petersburg 2018 hermitage general staff bracelet gold turquoise pearls (45668034095).jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 200, priceEGP_max: 600,
    qualityTip: { ar: "الفيروز الطبيعي أزرق مخضر، والمقلد غالبًا أزرق صريح", en: "Natural turquoise is blue-green; imitation is often pure blue" },
    negotiationTip: { ar: "ابدأ بحوالي 40% من السعر المعروض", en: "Start at around 40% of the asking price" }, lastUpdated: "2026-12-15",
  },
  {
    id: "silver-cuff", name: { ar: "إسورة فضية", en: "Silver Cuff Bracelet", es: "Pulsera de Plata", fr: "Bracelet manchette en argent", de: "Silberarmreif", it: "Bracciale a cuffia in argento", zh: "银手镯", ja: "シルバーカフ", ko: "은 커프 팔찌", ru: "Серебряный браслет-кафф" },
    category: "jewelry", image: commons("Egyptian silver bracelet.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 350, priceEGP_max: 900,
    qualityTip: { ar: "الفضة 925 عليها ختم، وتأكد من الوزن", en: "925 silver has a stamp; check the weight" },
    negotiationTip: { ar: "اسأل عن سعر الجرام عند ادعاء الفضّة الأصليّة", en: "Ask for the per-gram price when told it is genuine silver" }, lastUpdated: "2026-12-15",
  },
  {
    id: "pharaoh-pendant", name: { ar: "قلادة فرعونية", en: "Pharaoh Pendant", es: "Colgante de Faraón", fr: "Pendentif Pharaon", de: "Pharaonen-Anhänger", it: "Ciondolo Faraone", zh: "法老吊坠", ja: "ファラオペンダント", ko: "파라오 펜던트", ru: "Кулон фараона" },
    category: "jewelry", image: commons("Pendant, Pharaoh; Modern (AM 1926.194-3).jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 180, priceEGP_max: 500,
    qualityTip: { ar: "التفاصيل الدقيقة توحي بصنعة أفضل", en: "Fine details indicate better craftsmanship" },
    negotiationTip: { ar: "قارن عينة واحدة في ثلاثة متاجر على الأقل", en: "Compare the same style at at least three sellers" }, lastUpdated: "2026-12-15",
  },
  {
    id: "cleopatra-necklace", name: { ar: "طقم كليوباترا", en: "Cleopatra Necklace Set", es: "Collar de Cleopatra", fr: "Parure Cléopâtre", de: "Cleopatra-Halskette", it: "Parure Cleopatra", zh: "克利奥帕特拉项链套装", ja: "クレオパトラネックレスセット", ko: "클레오파트라 목걸이 세트", ru: "Комплект Клеопатры" },
    category: "jewelry", image: commons("Greek - Necklace with Butterfly Pendant - Walters 57386.jpg"), imageSource: "Wikimedia Commons - Walters Art Museum",
    priceEGP_min: 400, priceEGP_max: 1200,
    qualityTip: { ar: "افحص كل القطع واتساق التجهيز والإغلاق", en: "Inspect every piece and the consistency of clasps and finish" },
    negotiationTip: { ar: "اطلب خصمًا إذا اشتريت الطقم كاملًا", en: "Ask for a set discount when buying the full bundle" }, lastUpdated: "2026-12-15",
  },

  {
    id: "mini-sphinx", name: { ar: "تمثال أبو الهول مصغر", en: "Mini Sphinx Statue", es: "Estatua miniatura de Esfinge", fr: "Petit Sphinx", de: "Miniatur-Sphinx", it: "Sfinge in miniatura", zh: "迷你狮身人面像", ja: "ミニスフィンクス", ko: "미니 스핑크스", ru: "Мини-сфинкс" },
    category: "statues", image: commons("Sphinx at Universitetskaya Embankment (img1).jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 100, priceEGP_max: 350,
    qualityTip: { ar: "الحجر الحقيقي ثقيل نسبيًا، والبلاستيك خفيف", en: "Real stone is relatively heavy; plastic is light" },
    negotiationTip: { ar: "ابدأ بحوالي 30% من السعر المعروض", en: "Start at around 30% of the asking price" }, lastUpdated: "2026-12-15",
  },
  {
    id: "anubis-statue", name: { ar: "تمثال أنوبيس", en: "Anubis Statue", es: "Estatua de Anubis", fr: "Statue d'Anubis", de: "Anubis-Statue", it: "Statua di Anubi", zh: "阿努比斯雕像", ja: "アヌビス像", ko: "아누비스 조각상", ru: "Статуя Анубиса" },
    category: "statues", image: commons("Anubis coffer-N 4094-IMG 0285-gradient.jpg"), imageSource: "Wikimedia Commons - Musée du Louvre",
    priceEGP_min: 150, priceEGP_max: 500,
    qualityTip: { ar: "الصبغة السوداء المتجانسة والأسطح الناعمة علامة جودة", en: "Consistent black finish and smooth surfaces indicate quality" },
    negotiationTip: { ar: "التماثيل الكبيرة غالبًا لها مجال تفاوض أكبر", en: "Larger statues usually have more negotiation room" }, lastUpdated: "2026-12-15",
  },
  {
    id: "horus-falcon", name: { ar: "تمثال حورس (صقر)", en: "Horus Falcon Statue", es: "Estatua de Halcón Horus", fr: "Statue de Faucon Horus", de: "Horus-Falke-Statue", it: "Statua del Falco Horus", zh: "荷鲁斯猎鹰雕像", ja: "ホルスの隼像", ko: "호루스 매 조각상", ru: "Статуя сокола Гора" },
    category: "statues", image: commons("Horus falcon statue.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 200, priceEGP_max: 600,
    qualityTip: { ar: "تفاصيل الريش والأجنحة تدل على جودة الصنعة", en: "Feather and wing details indicate craftsmanship" },
    negotiationTip: { ar: "اسأل عن خصم الحزمة عند شراء عدة قطع", en: "Ask for a bundle discount when buying multiple pieces" }, lastUpdated: "2026-12-15",
  },
  {
    id: "cat-statue", name: { ar: "تمثال قط فرعونية", en: "Egyptian Cat Statue", es: "Estatua de Gato Egipcio", fr: "Statue de Chat Égyptien", de: "Ägyptische Katzenstatue", it: "Statua del Gatto Egizio", zh: "埃及猫雕像", ja: "エジプト猫像", ko: "이집트 고양이 조각상", ru: "Статуя египетской кошки" },
    category: "statues", image: commons("Egyptian cat statue.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 120, priceEGP_max: 400,
    qualityTip: { ar: "البرونز الأصلي يتغير لونه مع الزمن", en: "Real bronze develops a patina over time" },
    negotiationTip: { ar: "القطع الصغيرة عادة أرخص كثيرًا من الكبيرة", en: "Small pieces are usually much cheaper than large ones" }, lastUpdated: "2026-12-15",
  },
  {
    id: "pharaoh-bust", name: { ar: "تمثال نصفي فرعون", en: "Pharaoh Bust", es: "Busto de Faraón", fr: "Buste de Pharaon", de: "Pharaonenbüste", it: "Busto del Faraone", zh: "法老半身像", ja: "ファラオの胸像", ko: "파라오 반신상", ru: "Бюст фараона" },
    category: "statues", image: commons("Pharaoh bust.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 250, priceEGP_max: 800,
    qualityTip: { ar: "افحص الثبات والقاعدة، والأجزاء التي قد تتشقق", en: "Check stability, the base, and any cracks" },
    negotiationTip: { ar: "اسأل إذا كان توصيل القاهرة مجانًا", en: "Ask whether Cairo delivery is included" }, lastUpdated: "2026-12-15",
  },
  {
    id: "bes-figurine", name: { ar: "تمثال بس", en: "Bes Figurine", es: "Figurilla de Bes", fr: "Figurine de Bes", de: "Bes-Figurine", it: "Statuetta di Bes", zh: "贝斯小雕像", ja: "ベスの小像", ko: "베스 소형상", ru: "Статуэтка Беса" },
    category: "statues", image: commons("Bes figurine.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 80, priceEGP_max: 250,
    qualityTip: { ar: "بس رمز للحماية، والشكل الواضح والتشطيب مهمان", en: "Bes is a protective figure; clear shape and finish matter" },
    negotiationTip: { ar: "شراء عدة قطع كهدايا يتيح خصمًا أكثر", en: "Buying several gifts can provide a better bundle discount" }, lastUpdated: "2026-12-15",
  },
  {
    id: "pyramid-model", name: { ar: "هرم مصغر", en: "Mini Pyramid Model", es: "Pirámide en miniatura", fr: "Miniature de Pyramide", de: "Miniatur-Pyramide", it: "Piramide in miniatura", zh: "迷你金字塔", ja: "ミニピラミッド", ko: "미니 피라미드", ru: "Мини-пирамида" },
    category: "statues", image: commons("Pyramid model.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 60, priceEGP_max: 200,
    qualityTip: { ar: "الحجر الجيري خفيف نسبيًا مقارنة بالرخام", en: "Limestone is lighter than marble" },
    negotiationTip: { ar: "الموديل الصغير أرخص، لكن التفاصيل أقل", en: "Small models are cheaper but less detailed" }, lastUpdated: "2026-12-15",
  },

  {
    id: "papyrus-pharaoh", name: { ar: "لوحة بردي - مشهد فرعوني", en: "Pharaoh Scene Papyrus", es: "Papiro con escena de Faraón", fr: "Papyrus scène de Pharaon", de: "Papyrus Pharaonen-Szene", it: "Papiro scena del Faraone", zh: "法老场景莎草纸", ja: "ファラオのパピルス", ko: "파라오 파피루스", ru: "Папирус со сценой фараона" },
    category: "papyrus", image: commons("Egyptian papyrus.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 80, priceEGP_max: 300,
    qualityTip: { ar: "البردي الحقيقي خشن نسبيًا، والورق العادي أملس", en: "Real papyrus is relatively rough; ordinary paper is smooth" },
    negotiationTip: { ar: "اطلب إثبات مصدر أو شهادة أصالة إن وُجدت", en: "Ask for an origin or authenticity certificate if offered" }, lastUpdated: "2026-12-15",
  },
  {
    id: "papyrus-dead", name: { ar: "بردية كتاب الموتى", en: "Book of the Dead Papyrus", es: "Papiro del Libro de los Muertos", fr: "Papyrus Livre des Morts", de: "Totenbuch-Papyrus", it: "Papiro Libro dei Morti", zh: "死者之书莎草纸", ja: "死者の書パピルス", ko: "죽음의 서 파피루스", ru: "Папирус Книги Мёртвых" },
    category: "papyrus", image: commons("Book of the Dead papyrus.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 150, priceEGP_max: 500,
    qualityTip: { ar: "النقوش الدقيقة وتساوي الألوان تدل على الرسم الجيد", en: "Fine details and consistent colors indicate good artwork" },
    negotiationTip: { ar: "احسب الحجم وجودة الإطار قبل المقارنة بالسعر", en: "Compare size and frame quality before comparing prices" }, lastUpdated: "2026-12-15",
  },
  {
    id: "papyrus-ankh", name: { ar: "بردية عنخ", en: "Ankh Papyrus", es: "Papiro Ankh", fr: "Papyrus Ankh", de: "Ankh-Papyrus", it: "Papiro Ankh", zh: "安卡莎草纸", ja: "アンク・パピルス", ko: "앙크 파피루스", ru: "Папирус Анх" },
    category: "papyrus", image: commons("Ankh on papyrus.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 60, priceEGP_max: 180,
    qualityTip: { ar: "الألوان الطبيعية أكثر احتمالًا للبقاء دون تقشر", en: "Natural pigments are more likely to remain stable" },
    negotiationTip: { ar: "شراء عدة قطع كهدايا يتيح خصمًا", en: "Buying several pieces as gifts may allow a bundle discount" }, lastUpdated: "2026-12-15",
  },
  {
    id: "papyrus-nile", name: { ar: "بردية مشهد النيل", en: "Nile Scene Papyrus", es: "Papiro escena del Nilo", fr: "Papyrus scène du Nil", de: "Nil-Szene-Papyrus", it: "Papiro scena del Nilo", zh: "尼罗河场景莎草纸", ja: "ナイルの風景パピルス", ko: "나일 강 파피루스", ru: "Папирус с видом на Нил" },
    category: "papyrus", image: commons("Nile papyrus.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 100, priceEGP_max: 350,
    qualityTip: { ar: "المناظر الطبيعية تتطلب تنسيقًا أدق للألوان والخطوط", en: "Landscape scenes require careful color and line work" },
    negotiationTip: { ar: "اطلب تغليفًا مجانيًا إذا كان السعر فوق 200 جنيه", en: "Ask for free wrapping when the price is above 200 EGP" }, lastUpdated: "2026-12-15",
  },
  {
    id: "papyrus-custom", name: { ar: "بردية مخصصة بالاسم", en: "Custom Name Papyrus", es: "Papiro con nombre personalizado", fr: "Papyrus personnalisé", de: "Personalisierter Papyrus", it: "Papiro personalizzato", zh: "定制名字莎草纸", ja: "名前入りパピルス", ko: "이름 맞춤 파피루스", ru: "Персональный папирус" },
    category: "papyrus", image: commons("Custom papyrus.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 120, priceEGP_max: 400,
    qualityTip: { ar: "اطلب معاينة الاسم المكتوب قبل التأكيد", en: "Ask to preview the name before confirming" },
    negotiationTip: { ar: "التخصيص يضيف تكلفة؛ تفاوض على السعر الكلي", en: "Customization adds cost; negotiate the total price" }, lastUpdated: "2026-12-15",
  },

  {
    id: "linen-scarf", name: { ar: "وشاح كتان", en: "Linen Scarf", es: "Bufanda de lino", fr: "Écharpe en lin", de: "Leinenschal", it: "Sciarpa di lino", zh: "亚麻围巾", ja: "リネンスカーフ", ko: "리넨 스카프", ru: "Льняной шарф" },
    category: "textiles", image: commons("Egyptian linen scarf.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 150, priceEGP_max: 450,
    qualityTip: { ar: "الكتان المصري معروف بجودته؛ تحقق من ملصق الصنع", en: "Egyptian linen is known for quality; check the origin label" },
    negotiationTip: { ar: "الألوان غير المصبوغة قد تكون أرخص", en: "Natural or undyed colors may cost less" }, lastUpdated: "2026-12-15",
  },
  {
    id: "egyptian-rug", name: { ar: "سجادة مصرية", en: "Egyptian Rug", es: "Alfombra egipcia", fr: "Tapis égyptien", de: "Ägyptischer Teppich", it: "Tappeto egizio", zh: "埃及地毯", ja: "エジプト絨毯", ko: "이집트 러그", ru: "Египетский ковёр" },
    category: "textiles", image: commons("Egyptian rug.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 800, priceEGP_max: 3500,
    qualityTip: { ar: "العمل اليدوي أغلى من الآلي؛ افحص ظهر العقد والخلفية", en: "Handmade rugs cost more than machine-made; inspect knots and backing" },
    negotiationTip: { ar: "السجاد الكبير قد يتيح هامش تفاوض واضحًا", en: "Large rugs may allow substantial negotiation" }, lastUpdated: "2026-12-15",
  },
  {
    id: "tapestry-pharaoh", name: { ar: "مشنفرجة فرعونية", en: "Pharaoh Tapestry", es: "Tapiz de Faraón", fr: "Tapisserie de Pharaon", de: "Pharaonen-Tapete", it: "Arazzo del Faraone", zh: "法老挂毯", ja: "ファラオタペストリー", ko: "파라오 태피스트리", ru: "Гобелен фараона" },
    category: "textiles", image: commons("Pharaoh tapestry.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 400, priceEGP_max: 1500,
    qualityTip: { ar: "التطريز اليدوي أدق غالبًا وأغلى من الآلي", en: "Hand embroidery is usually finer and costlier than machine work" },
    negotiationTip: { ar: "اطلب خصمًا عند شراء أكثر من قطعة", en: "Ask for a discount when buying more than one" }, lastUpdated: "2026-12-15",
  },
  {
    id: "cotton-tshirt", name: { ar: "تيشيرت قطن فرعونية", en: "Pharaoh Cotton T-Shirt", es: "Camiseta de algodón faraónica", fr: "T-shirt coton pharaon", de: "Pharaonen-Baumwoll-T-Shirt", it: "T-shirt cotone faraone", zh: "法老棉T恤", ja: "ファラオコットンTシャツ", ko: "파라오 면 티셔츠", ru: "Футболка с фараоном" },
    category: "textiles", image: commons("Egyptian cotton shirt.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 120, priceEGP_max: 300,
    qualityTip: { ar: "افحص نسبة القطن وطباعة لا تتقشر بسهولة", en: "Check cotton percentage and print durability" },
    negotiationTip: { ar: "اشتري قطعتين أو ثلاثًا لطلب خصم الحزمة", en: "Buy two or three items to request a bundle discount" }, lastUpdated: "2026-12-15",
  },
  {
    id: "embroidered-pillow", name: { ar: "مخدة مطرزة", en: "Embroidered Pillow", es: "Cojín bordado", fr: "Coussin brodé", de: "Gesticktes Kissen", it: "Cuscino ricamato", zh: "刺绣靠垫", ja: "刺繍クッション", ko: "자수 쿠션", ru: "Вышитая подушка" },
    category: "textiles", image: commons("Egyptian embroidered pillow.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 180, priceEGP_max: 500,
    qualityTip: { ar: "اسأل هل السعر يشمل الحشو أم الغطاء فقط", en: "Ask whether the price includes stuffing or only the cover" },
    negotiationTip: { ar: "زوج المخدات قد يكون أرخص نسبيًا من فرد واحد", en: "A pair may cost less per item than a single pillow" }, lastUpdated: "2026-12-15",
  },

  {
    id: "tut-mask-souvenir", name: { ar: "قناع توت عنخ آمون تذكاري", en: "Tutankhamun Mask Souvenir", es: "Máscara de Tutankamón", fr: "Masque de Toutânkhamon", de: "Tutanchamun-Maske", it: "Maschera di Tutankhamon", zh: "图坦卡蒙面具纪念品", ja: "ツタンカーメンのマスク", ko: "투탄카몬 마스크 기념품", ru: "Маска Тутанхамона" },
    category: "souvenirs", image: commons("Tutankhamun mask souvenir.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 80, priceEGP_max: 350,
    qualityTip: { ar: "الراتنج أثقل من البلاستيك وغالبًا أجود تشطيبًا", en: "Resin is heavier than plastic and often has better finish" },
    negotiationTip: { ar: "الحجم الصغير الأرخص يتطلب أقل تفاصيل", en: "Cheaper small sizes naturally have less detail" }, lastUpdated: "2026-12-15",
  },
  {
    id: "mini-sarcophagus", name: { ar: "تابوت مصغر", en: "Mini Sarcophagus", es: "Sarcófago en miniatura", fr: "Mini-sarcophage", de: "Mini-Sarkophag", it: "Mini-sarcofago", zh: "迷你石棺", ja: "ミニ石棺", ko: "미니 관", ru: "Мини-саркофаг" },
    category: "souvenirs", image: commons("Egyptian sarcophagus.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 150, priceEGP_max: 500,
    qualityTip: { ar: "تأكد أن الغطاء متحرك ومثبت جيدًا", en: "Check that the lid is removable and fits securely" },
    negotiationTip: { ar: "اطلب تغليف هدية مجانيًا", en: "Ask for free gift wrapping" }, lastUpdated: "2026-12-15",
  },
  {
    id: "egyptian-magnet", name: { ar: "مغناطيس تذكاري", en: "Egyptian Souvenir Magnet", es: "Imán de recuerdo egipcio", fr: "Aimant souvenir égyptien", de: "Ägyptischer Souvenir-Magnet", it: "Magnete souvenir egizio", zh: "埃及纪念磁铁", ja: "エジプトお土産マグネット", ko: "이집트 기념 자석", ru: "Египетский магнит-сувенир" },
    category: "souvenirs", image: commons("Egypt magnet.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 20, priceEGP_max: 80,
    qualityTip: { ar: "الراتنج أثقل وأكثر مقاومة من البلاستيك الرخيص", en: "Resin is heavier and more durable than cheap plastic" },
    negotiationTip: { ar: "الشراء بكميات يتيح خصمًا واضحًا", en: "Bulk buying allows a clear discount" }, lastUpdated: "2026-12-15",
  },
  {
    id: "postcard-set", name: { ar: "طقم بطاقات بريدية", en: "Postcard Set", es: "Set de postales", fr: "Lot de cartes postales", de: "Postkartenset", it: "Set di cartoline", zh: "明信片套装", ja: "ポストカードセット", ko: "엽서 세트", ru: "Набор открыток" },
    category: "souvenirs", image: commons("Egypt postcards.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 30, priceEGP_max: 100,
    qualityTip: { ar: "الورق السميك يحافظ على الألوان والطباعة", en: "Thick paper preserves print and colors better" },
    negotiationTip: { ar: "الطقم الأرخص من شراء البطاقات منفردة", en: "A set is usually cheaper than buying singles" }, lastUpdated: "2026-12-15",
  },
  {
    id: "keychain-souvenir", name: { ar: "ميدالية مفاتيح تذكارية", en: "Egyptian Keychain", es: "Llavero egipcio", fr: "Porte-clés égyptien", de: "Ägyptischer Schlüsselanhänger", it: "Portachiavi egizio", zh: "埃及钥匙扣", ja: "エジプトキーホルダー", ko: "이집트 열쇠고리", ru: "Египетский брелок" },
    category: "souvenirs", image: commons("Egypt keychain.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 25, priceEGP_max: 90,
    qualityTip: { ar: "المعدن أثقل وأجود من البلاستيك", en: "Metal is heavier and better than plastic" },
    negotiationTip: { ar: "اشتري عدة قطع واطلب خصمًا", en: "Buy several and ask for a discount" }, lastUpdated: "2026-12-15",
  },

  {
    id: "alabaster-vase", name: { ar: "مزهرية المرمر", en: "Alabaster Vase", es: "Jarrón de alabastro", fr: "Vase en albâtre", de: "Alabastervase", it: "Vaso in alabastro", zh: "雪花石膏花瓶", ja: "アラバスターベース", ko: "알라바스터 화병", ru: "Алабастровая ваза" },
    category: "home", image: commons("Alabaster vase.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 200, priceEGP_max: 800,
    qualityTip: { ar: "المرمر الحقيقي بارد للمسة؛ افحص وزن القطعة", en: "Real alabaster feels cool to the touch; check weight" },
    negotiationTip: { ar: "اطلب خصمًا عند شراء زوج", en: "Ask for a pair discount" }, lastUpdated: "2026-12-15",
  },
  {
    id: "oil-lamp", name: { ar: "مصباح زيت فرعوني", en: "Egyptian Oil Lamp", es: "Lámpara de aceite egipcia", fr: "Lampe à huile égyptienne", de: "Ägyptische Öllampe", it: "Lampada a olio egizia", zh: "埃及油灯", ja: "エジプト油ランプ", ko: "이집트 기름 램프", ru: "Египетская масляная лампа" },
    category: "home", image: commons("Egyptian oil lamp.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 100, priceEGP_max: 350,
    qualityTip: { ar: "الفخار اليدوي قد يحمل اختلافات صغيرة طبيعية", en: "Handmade pottery may have natural small variations" },
    negotiationTip: { ar: "اطلب فتيلًا أو شمعًا مع المصباح", en: "Ask for a wick or candle with the lamp" }, lastUpdated: "2026-12-15",
  },
  {
    id: "incense-set", name: { ar: "طقم بخور", en: "Incense Set", es: "Set de incienso", fr: "Set d'encens", de: "Weihrauch-Set", it: "Set di incenso", zh: "香薰套装", ja: "お香セット", ko: "향 세트", ru: "Набор благовоний" },
    category: "home", image: commons("Egyptian incense.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 80, priceEGP_max: 250,
    qualityTip: { ar: "اللبان الطبيعي له رائحة خشبية، والمقلد كيميائية", en: "Natural frankincense smells woody; imitation is often chemical" },
    negotiationTip: { ar: "شراء عدة أطقم يتيح خصمًا", en: "Buying several sets may allow a discount" }, lastUpdated: "2026-12-15",
  },
  {
    id: "perfume-oil", name: { ar: "زيت عطري مصري", en: "Egyptian Perfume Oil", es: "Aceite de perfume egipcio", fr: "Huile de parfum égyptienne", de: "Ägyptisches Parfümöl", it: "Olio profumato egizio", zh: "埃及香水油", ja: "エジプト香水オイル", ko: "이집트 향수 오일", ru: "Египетское парфюмерное масло" },
    category: "home", image: commons("Egyptian perfume.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 120, priceEGP_max: 400,
    qualityTip: { ar: "اسأل عن التركيز ونوع الزجاجة وحجم العبوة", en: "Ask about concentration, bottle type, and volume" },
    negotiationTip: { ar: "العبوات الصغيرة أرخص، لكن لكل جرام قد تكون الأغلى", en: "Small bottles are cheaper overall but may cost more per gram" }, lastUpdated: "2026-12-15",
  },
  {
    id: "henna-kit", name: { ar: "طقم حنة", en: "Henna Kit", es: "Kit de henna", fr: "Kit de henné", de: "Henna-Set", it: "Kit di henné", zh: "海娜套装", ja: "ヘナキット", ko: "헤나 세트", ru: "Набор хны" },
    category: "home", image: commons("Henna kit.jpg"), imageSource: "Wikimedia Commons",
    priceEGP_min: 60, priceEGP_max: 200,
    qualityTip: { ar: "الحنة الطبيعية تمتد بين البني والأخضر، تجنب الادعاءات السوداء الدائمة", en: "Natural henna is brown or greenish; avoid claims of permanent black dye" },
    negotiationTip: { ar: "اطلب عبوة إضافية مع الطقم", en: "Ask for an extra paste tube with the kit" }, lastUpdated: "2026-12-15",
  },
];
