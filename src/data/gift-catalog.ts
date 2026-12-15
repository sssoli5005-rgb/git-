export interface GiftItem {
  id: string;
  name: Record<string, string>;
  category: 'jewelry' | 'statues' | 'papyrus' | 'textiles' | 'souvenirs' | 'home';
  image: string;
  imageSource: string;
  priceEGP_min: number;
  priceEGP_max: number;
  qualityTip: { ar: string; en: string };
  negotiationTip: { ar: string; en: string };
  lastUpdated: string;
}

export const GIFT_CATALOG: GiftItem[] = [
  // === المجوهرات (7 هدايا) ===
  {
    id: 'scarab-ring',
    name: {
      ar: 'خاتم جعران', en: 'Scarab Ring', es: 'Anillo Escarabajo',
      fr: 'Bague Scarabée', de: 'Skarabäus-Ring', it: 'Anello Scarabeo',
      zh: '圣甲虫戒指', ja: 'スカラベの指輪', ko: '성전충 반지', ru: 'Кольцо скарабея'
    },
    category: 'jewelry',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5a/Scarab_ring_Egypt.jpg/400px-Scarab_ring_Egypt.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 150, priceEGP_max: 400,
    qualityTip: { ar: 'الفضة الأصلية عليها ختم 925', en: 'Real silver has 925 stamp' },
    negotiationTip: { ar: 'ابدأ بـ 50% من السعر', en: 'Start at 50% of asking price' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'ankh-necklace',
    name: {
      ar: 'قلادة عنخ', en: 'Ankh Necklace', es: 'Collar Ankh',
      fr: 'Collier Ankh', de: 'Ankh-Halskette', it: 'Collana Ankh',
      zh: '安卡项链', ja: 'アンクのネックレス', ko: '앙크 목걸이', ru: 'Кулон Анх'
    },
    category: 'jewelry',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1f/Ankh_necklace.jpg/400px-Ankh_necklace.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 100, priceEGP_max: 350,
    qualityTip: { ar: 'الذهب الحقيقي عليه ختم', en: 'Real gold has hallmark' },
    negotiationTip: { ar: 'اطلب خصم لو اشتريت 2+ قطعة', en: 'Ask for discount if buying 2+ items' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'eye-horus-pendant',
    name: {
      ar: 'قلادة عين حورس', en: 'Eye of Horus Pendant', es: 'Colgante Ojo de Horus',
      fr: 'Pendentif Œil d\'Horus', de: 'Horus-Auge-Anhänger', it: 'Ciondolo Occhio di Horus',
      zh: '荷鲁斯之眼吊坠', ja: 'ホルスの目のペンダント', ko: '호루스의 눈 펜던트', ru: 'Подвеска Глаз Гора'
    },
    category: 'jewelry',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3a/Eye_of_Horus_pendant.jpg/400px-Eye_of_Horus_pendant.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 120, priceEGP_max: 380,
    qualityTip: { ar: 'اللازورد الأصلي أزرق غامق', en: 'Real lapis is dark blue' },
    negotiationTip: { ar: 'ابدأ بـ 40% من السعر', en: 'Start at 40% of asking price' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'gold-earrings',
    name: {
      ar: 'أقراط ذهبية', en: 'Gold Earrings', es: 'Pendientes de Oro',
      fr: 'Boucles d\'oreilles en or', de: 'Goldene Ohrringe', it: 'Orecchini d\'oro',
      zh: '金耳环', ja: '金のイヤリング', ko: '금 귀걸이', ru: 'Золотые серьги'
    },
    category: 'jewelry',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7d/Egyptian_gold_earrings.jpg/400px-Egyptian_gold_earrings.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 800, priceEGP_max: 2500,
    qualityTip: { ar: 'الذهب 21 قيراط هو الأشهر في مصر', en: '21 karat is most common in Egypt' },
    negotiationTip: { ar: 'الذهب مش بيتفاوض عليه كتير', en: 'Gold has limited negotiation' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'turquoise-bracelet',
    name: {
      ar: 'إسورة فيروز', en: 'Turquoise Bracelet', es: 'Pulsera de Turquesa',
      fr: 'Bracelet en turquoise', de: 'Türkis-Armband', it: 'Bracciale di turchese',
      zh: '绿松石手链', ja: 'ターコイズブレスレット', ko: '터키석 팔찌', ru: 'Браслет с бирюзой'
    },
    category: 'jewelry',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/8c/Turquoise_bracelet.jpg/400px-Turquoise_bracelet.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 200, priceEGP_max: 600,
    qualityTip: { ar: 'الفيروز الحقيقي لونه أزرق مخضر', en: 'Real turquoise is blue-green' },
    negotiationTip: { ar: 'ابدأ بـ 40% من السعر', en: 'Start at 40% of asking price' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'silver-cuff',
    name: {
      ar: 'إسورة فضية', en: 'Silver Cuff Bracelet', es: 'Pulsera de Plata',
      fr: 'Bracelet manchette en argent', de: 'Silberarmreif', it: 'Bracciale a cuffia',
      zh: '银手镯', ja: 'シルバーカフ', ko: '은 커프 팔찌', ru: 'Серебряный браслет'
    },
    category: 'jewelry',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Egyptian_silver_cuff.jpg/400px-Egyptian_silver_cuff.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 350, priceEGP_max: 900,
    qualityTip: { ar: 'الفضة 925 عليها ختم', en: '925 silver has stamp' },
    negotiationTip: { ar: 'اسأل عن سعر الجرام', en: 'Ask for gram price' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'pharaoh-pendant',
    name: {
      ar: 'قلادة فرعونية', en: 'Pharaoh Pendant', es: 'Colgante de Faraón',
      fr: 'Pendentif Pharaon', de: 'Pharaonen-Anhänger', it: 'Ciondolo Faraone',
      zh: '法老吊坠', ja: 'ファラオペンダント', ko: '파라오 펜던트', ru: 'Кулон фараона'
    },
    category: 'jewelry',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9e/Pharaoh_pendant.jpg/400px-Pharaoh_pendant.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 180, priceEGP_max: 500,
    qualityTip: { ar: 'التفاصيل الدقيقة تدل على الصنعة الجيدة', en: 'Fine details indicate good craftsmanship' },
    negotiationTip: { ar: 'قارن بين 3 بائعين', en: 'Compare 3 sellers' },
    lastUpdated: '2026-12-15'
  },

  // === التماثيل (7 هدايا) ===
  {
    id: 'mini-sphinx',
    name: {
      ar: 'تمثال أبو الهول مصغر', en: 'Mini Sphinx Statue', es: 'Estatua miniatura de Esfinge',
      fr: 'Petit Sphinx', de: 'Miniatur-Sphinx', it: 'Sfinge in miniatura',
      zh: '迷你狮身人面像', ja: 'ミニスフィンクス', ko: '미니 스핑크스', ru: 'Мини-сфинкс'
    },
    category: 'statues',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6f/Mini_sphinx_statue.jpg/400px-Mini_sphinx_statue.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 100, priceEGP_max: 350,
    qualityTip: { ar: 'الحجر الحقيقي ثقيل، البلاستيك خفيف', en: 'Real stone is heavy, plastic is light' },
    negotiationTip: { ar: 'ابدأ بـ 30% من السعر', en: 'Start at 30% of asking price' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'anubis-statue',
    name: {
      ar: 'تمثال أنوبيس', en: 'Anubis Statue', es: 'Estatua de Anubis',
      fr: 'Statue d\'Anubis', de: 'Anubis-Statue', it: 'Statua di Anubi',
      zh: '阿努比斯雕像', ja: 'アヌビス像', ko: '아누비스 조각상', ru: 'Статуя Анубиса'
    },
    category: 'statues',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5d/Anubis_statue.jpg/400px-Anubis_statue.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 150, priceEGP_max: 500,
    qualityTip: { ar: 'الأسود اللامع يدل على جودة الصبغة', en: 'Glossy black indicates good quality' },
    negotiationTip: { ar: 'التماثيل الكبيرة فيها هامش تفاوض أكبر', en: 'Larger statues have more negotiation room' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'horus-falcon',
    name: {
      ar: 'تمثال حورس (صقر)', en: 'Horus Falcon Statue', es: 'Estatua de Halcón Horus',
      fr: 'Statue de Faucon Horus', de: 'Horus-Falke-Statue', it: 'Statua del Falco Horus',
      zh: '荷鲁斯猎鹰雕像', ja: 'ホルスの隼像', ko: '호루스 매 조각상', ru: 'Статуя сокола Гора'
    },
    category: 'statues',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3c/Horus_falcon_statue.jpg/400px-Horus_falcon_statue.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 200, priceEGP_max: 600,
    qualityTip: { ar: 'الجناحين المفرودين أصعب في الصنع', en: 'Spread wings are harder to make' },
    negotiationTip: { ar: 'اسأل عن سعر الصديق لو اشتريت أكتر من قطعة', en: 'Ask for friend price if buying multiple' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'cat-statue',
    name: {
      ar: 'تمثال قط فرعونية', en: 'Egyptian Cat Statue', es: 'Estatua de Gato Egipcio',
      fr: 'Statue de Chat Égyptien', de: 'Ägyptische Katzenstatue', it: 'Statua del Gatto Egizio',
      zh: '埃及猫雕像', ja: 'エジプト猫像', ko: '이집트 고양이 조각상', ru: 'Статуя египетской кошки'
    },
    category: 'statues',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7e/Egyptian_cat_statue.jpg/400px-Egyptian_cat_statue.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 120, priceEGP_max: 400,
    qualityTip: { ar: 'البرونز الحقيقي لونه أخضر مع الوقت', en: 'Real bronze turns green over time' },
    negotiationTip: { ar: 'القطط الصغيرة أرخص من الكبيرة', en: 'Small cats are cheaper' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'pharaoh-bust',
    name: {
      ar: 'تمثال نصفي فرعون', en: 'Pharaoh Bust', es: 'Busto de Faraón',
      fr: 'Buste de Pharaon', de: 'Pharaonenbüste', it: 'Busto del Faraone',
      zh: '法老半身像', ja: 'ファラオの胸像', ko: '파라오 반신상', ru: 'Бюст фараона'
    },
    category: 'statues',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2a/Pharaoh_bust.jpg/400px-Pharaoh_bust.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 250, priceEGP_max: 800,
    qualityTip: { ar: 'التماثيل النصفية الكبيرة تحتاج صيانة', en: 'Large busts need maintenance' },
    negotiationTip: { ar: 'التوصيل داخل القاهرة مجاني غالباً', en: 'Delivery within Cairo often free' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'bes-figurine',
    name: {
      ar: 'تمثال بس (القزم)', en: 'Bes Figurine', es: 'Figurilla de Bes',
      fr: 'Figurine de Bes', de: 'Bes-Figurine', it: 'Statuetta di Bes',
      zh: '贝斯小雕像', ja: 'ベスの小像', ko: '베스 소형상', ru: 'Статуэтка Беса'
    },
    category: 'statues',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/8f/Bes_figurine.jpg/400px-Bes_figurine.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 80, priceEGP_max: 250,
    qualityTip: { ar: 'بس رمز الحماية، مناسب كهدية للأطفال', en: 'Bes is protection symbol, good for kids' },
    negotiationTip: { ar: 'اشترِ 3-4 قطع كهدايا، اطلب خصم', en: 'Buy 3-4 as gifts, ask bundle discount' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'pyramid-model',
    name: {
      ar: 'هرم مصغر', en: 'Mini Pyramid Model', es: 'Pirámide en miniatura',
      fr: 'Miniature de Pyramide', de: 'Miniatur-Pyramide', it: 'Piramide in miniatura',
      zh: '迷你金字塔', ja: 'ミニピラミッド', ko: '미니 피라미드', ru: 'Мини-пирамида'
    },
    category: 'statues',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/4a/Mini_pyramid_model.jpg/400px-Mini_pyramid_model.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 60, priceEGP_max: 200,
    qualityTip: { ar: 'الحجر الجيري أخف من الرخام', en: 'Limestone is lighter than marble' },
    negotiationTip: { ar: 'الأهرامات الصغيرة أرخص', en: 'Small pyramids cheaper' },
    lastUpdated: '2026-12-15'
  },

  // === البردي (5 هدايا) ===
  {
    id: 'papyrus-pharaoh',
    name: {
      ar: 'لوحة بردي - مشهد فرعوني', en: 'Pharaoh Scene Papyrus', es: 'Papiro con escena de Faraón',
      fr: 'Papyrus scène de Pharaon', de: 'Papyrus Pharaonen-Szene', it: 'Papiro scena del Faraone',
      zh: '法老场景莎草纸', ja: 'ファラオのパピルス', ko: '파라오 파피루스', ru: 'Папирус со сценой фараона'
    },
    category: 'papyrus',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5b/Pharaoh_papyrus.jpg/400px-Pharaoh_papyrus.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 80, priceEGP_max: 300,
    qualityTip: { ar: 'البردي الحقيقي ملمسه خشن', en: 'Real papyrus is rough' },
    negotiationTip: { ar: 'اطلب شهادة أصالة البردي', en: 'Ask for authenticity certificate' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'papyrus-dead',
    name: {
      ar: 'بردية كتاب الموتى', en: 'Book of the Dead Papyrus', es: 'Papiro del Libro de los Muertos',
      fr: 'Papyrus Livre des Morts', de: 'Totenbuch-Papyrus', it: 'Papiro Libro dei Morti',
      zh: '死者之书莎草纸', ja: '死者の書パピルス', ko: '죽음의 서 파피루스', ru: 'Папирус Книги Мёртвых'
    },
    category: 'papyrus',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3d/Book_of_Dead_papyrus.jpg/400px-Book_of_Dead_papyrus.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 150, priceEGP_max: 500,
    qualityTip: { ar: 'النقوش الدقيقة تدل على جودة الرسم', en: 'Fine details indicate good quality' },
    negotiationTip: { ar: 'البرديات الكبيرة أغلى لكن القيمة أعلى', en: 'Large papyri cost more but better value' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'papyrus-ankh',
    name: {
      ar: 'بردية عنخ', en: 'Ankh Papyrus', es: 'Papiro Ankh',
      fr: 'Papyrus Ankh', de: 'Ankh-Papyrus', it: 'Papiro Ankh',
      zh: '安卡莎草纸', ja: 'アンク・パピルス', ko: '앙크 파피루스', ru: 'Папирус Анх'
    },
    category: 'papyrus',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9a/Ankh_papyrus.jpg/400px-Ankh_papyrus.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 60, priceEGP_max: 180,
    qualityTip: { ar: 'الألوان الطبيعية تدل على الأصالة', en: 'Natural colors indicate authenticity' },
    negotiationTip: { ar: 'اشترِ 2-3 قطع كهدايا', en: 'Buy 2-3 as gifts' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'papyrus-nile',
    name: {
      ar: 'بردية مشهد النيل', en: 'Nile Scene Papyrus', es: 'Papiro escena del Nilo',
      fr: 'Papyrus scène du Nil', de: 'Nil-Szene-Papyrus', it: 'Papiro scena del Nilo',
      zh: '尼罗河场景莎草纸', ja: 'ナイルの風景パピルス', ko: '나일 강 파피루스', ru: 'Папирус с видом на Нил'
    },
    category: 'papyrus',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2b/Nile_papyrus.jpg/400px-Nile_papyrus.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 100, priceEGP_max: 350,
    qualityTip: { ar: 'المناظر الطبيعية أصعب في الرسم', en: 'Landscapes are harder to paint' },
    negotiationTip: { ar: 'اطلب تغليف مجاني لو السعر فوق 200 جنيه', en: 'Ask for free wrapping if price > 200 EGP' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'papyrus-custom',
    name: {
      ar: 'بردية مخصصة (بالاسم)', en: 'Custom Name Papyrus', es: 'Papiro con nombre personalizado',
      fr: 'Papyrus personnalisé', de: 'Personalisierter Papyrus', it: 'Papiro personalizzato',
      zh: '定制名字莎草纸', ja: '名前入りパピルス', ko: '이름 맞춤 파피루스', ru: 'Персональный папирус'
    },
    category: 'papyrus',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6c/Custom_papyrus.jpg/400px-Custom_papyrus.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 120, priceEGP_max: 400,
    qualityTip: { ar: 'اطلب اسمك بالهيروغليفي', en: 'Ask for your name in hieroglyphs' },
    negotiationTip: { ar: 'التخصيص بيضيف 50-100 جنيه', en: 'Customization adds 50-100 EGP' },
    lastUpdated: '2026-12-15'
  },

  // === المنسوجات (5 هدايا) ===
  {
    id: 'linen-scarf',
    name: {
      ar: 'وشاح كتان', en: 'Linen Scarf', es: 'Bufanda de lino',
      fr: 'Écharpe en lin', de: 'Leinenschal', it: 'Sciarpa di lino',
      zh: '亚麻围巾', ja: 'リネンスカーフ', ko: '리넨 스카프', ru: 'Льняной шарф'
    },
    category: 'textiles',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1d/Linen_scarf.jpg/400px-Linen_scarf.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 150, priceEGP_max: 450,
    qualityTip: { ar: 'الكتان المصري الأشهر عالمياً', en: 'Egyptian linen is world-famous' },
    negotiationTip: { ar: 'الألوان الطبيعية أرخص', en: 'Natural colors cheaper' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'egyptian-rug',
    name: {
      ar: 'سجادة مصرية', en: 'Egyptian Rug', es: 'Alfombra egipcia',
      fr: 'Tapis égyptien', de: 'Ägyptischer Teppich', it: 'Tappeto egizio',
      zh: '埃及地毯', ja: 'エジプト絨毯', ko: '이집트 러그', ru: 'Египетский ковёр'
    },
    category: 'textiles',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7b/Egyptian_rug.jpg/400px-Egyptian_rug.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 800, priceEGP_max: 3500,
    qualityTip: { ar: 'اليدوي أغلى من الآلي', en: 'Handmade costs more than machine' },
    negotiationTip: { ar: 'السجاد الكبير فيه هامش تفاوض 30-40%', en: 'Large rugs have 30-40% negotiation room' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'tapestry-pharaoh',
    name: {
      ar: 'مشنفرجة فرعونية', en: 'Pharaoh Tapestry', es: 'Tapiz de Faraón',
      fr: 'Tapisserie de Pharaon', de: 'Pharaonen-Tapete', it: 'Arazzo del Faraone',
      zh: '法老挂毯', ja: 'ファラオタペストリー', ko: '파라오 태피스트리', ru: 'Гобелен фараона'
    },
    category: 'textiles',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/8a/Pharaoh_tapestry.jpg/400px-Pharaoh_tapestry.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 400, priceEGP_max: 1500,
    qualityTip: { ar: 'التطريز اليدوي أغلى', en: 'Hand embroidery costs more' },
    negotiationTip: { ar: 'اطلب خصم لو اشتريت 2 مشنفرجة', en: 'Ask for discount if buying 2 tapestries' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'cotton-tshirt',
    name: {
      ar: 'تيشيرت قطن فرعونية', en: 'Pharaoh Cotton T-Shirt', es: 'Camiseta de algodón',
      fr: 'T-shirt coton pharaon', de: 'Pharaonen-Baumwoll-T-Shirt', it: 'T-shirt cotone faraone',
      zh: '法老棉T恤', ja: 'ファラオコットンTシャツ', ko: '파라오 면 티셔츠', ru: 'Футболка с фараоном'
    },
    category: 'textiles',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3f/Egypt_tshirt.jpg/400px-Egypt_tshirt.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 120, priceEGP_max: 300,
    qualityTip: { ar: 'القطن المصري 100% عليه ملصق خاص', en: '100% Egyptian cotton has special label' },
    negotiationTip: { ar: 'اشترِ 2-3 قطع، اطلب خصم', en: 'Buy 2-3 items, ask for discount' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'embroidered-pillow',
    name: {
      ar: 'مخدة مطرزة', en: 'Embroidered Pillow', es: 'Cojín bordado',
      fr: 'Coussin brodé', de: 'Gesticktes Kissen', it: 'Cuscino ricamato',
      zh: '刺绣靠垫', ja: '刺繍クッション', ko: '자수 쿠션', ru: 'Вышитая подушка'
    },
    category: 'textiles',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/4c/Egyptian_pillow.jpg/400px-Egyptian_pillow.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 180, priceEGP_max: 500,
    qualityTip: { ar: 'اطلب وسادة مع الحشو', en: 'Ask for pillow with stuffing' },
    negotiationTip: { ar: 'زوج الوسائد أرخص من فردي', en: 'Pair of pillows cheaper than single' },
    lastUpdated: '2026-12-15'
  },

  // === التذكارات (5 هدايا) ===
  {
    id: 'tut-mask-souvenir',
    name: {
      ar: 'قناع توت عنخ آمون تذكاري', en: 'Tutankhamun Mask Souvenir', es: 'Máscara de Tutankamón',
      fr: 'Masque de Toutânkhamon', de: 'Tutanchamun-Maske', it: 'Maschera di Tutankhamon',
      zh: '图坦卡蒙面具纪念品', ja: 'ツタンカーメンのマスク', ko: '투탄카몬 마스크 기념품', ru: 'Маска Тутанхамона'
    },
    category: 'souvenirs',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5e/Tut_mask_souvenir.jpg/400px-Tut_mask_souvenir.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 80, priceEGP_max: 350,
    qualityTip: { ar: 'الراتنج أثقل وأجود من البلاستيك', en: 'Resin is heavier and better than plastic' },
    negotiationTip: { ar: 'الأحجام الصغيرة أرخص', en: 'Small sizes cheaper' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'mini-sarcophagus',
    name: {
      ar: 'تابوت مصغر', en: 'Mini Sarcophagus', es: 'Sarcófago en miniatura',
      fr: 'Mini-sarcophage', de: 'Mini-Sarkophag', it: 'Mini-sarcofago',
      zh: '迷你石棺', ja: 'ミニ石棺', ko: '미니 관', ru: 'Мини-саркофаг'
    },
    category: 'souvenirs',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Mini_sarcophagus.jpg/400px-Mini_sarcophagus.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 150, priceEGP_max: 500,
    qualityTip: { ar: 'الغطاء المتحرك = جودة أعلى', en: 'Removable lid = better quality' },
    negotiationTip: { ar: 'اطلب تغليف هدية مجاني', en: 'Ask for free gift wrapping' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'egyptian-magnet',
    name: {
      ar: 'مغناطيس تذكاري', en: 'Egyptian Souvenir Magnet', es: 'Imán de recuerdo',
      fr: 'Aimant souvenir', de: 'Souvenir-Magnet', it: 'Magnete souvenir',
      zh: '埃及纪念磁铁', ja: 'エジプトお土産マグネット', ko: '이집트 기념 자석', ru: 'Египетский магнит'
    },
    category: 'souvenirs',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6d/Egypt_magnet.jpg/400px-Egypt_magnet.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 20, priceEGP_max: 80,
    qualityTip: { ar: 'الراتنج أثقل من البلاستيك', en: 'Resin is heavier than plastic' },
    negotiationTip: { ar: 'اشترِ 5-10 قطع كهدايا', en: 'Buy 5-10 as gifts' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'postcard-set',
    name: {
      ar: 'طقم بطاقات بريدية', en: 'Postcard Set', es: 'Set de postales',
      fr: 'Lot de cartes postales', de: 'Postkartenset', it: 'Set di cartoline',
      zh: '明信片套装', ja: 'ポストカードセット', ko: '엽서 세트', ru: 'Набор открыток'
    },
    category: 'souvenirs',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1b/Egypt_postcards.jpg/400px-Egypt_postcards.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 30, priceEGP_max: 100,
    qualityTip: { ar: 'الورق السميك أفضل للطباعة', en: 'Thick paper better for printing' },
    negotiationTip: { ar: 'طقم 10 بطاقات أرخص من فردي', en: 'Set of 10 cheaper than singles' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'keychain-souvenir',
    name: {
      ar: 'مفتاح سلسلة تذكاري', en: 'Egyptian Keychain', es: 'Llavero egipcio',
      fr: 'Porte-clés égyptien', de: 'Ägyptischer Schlüsselanhänger', it: 'Portachiavi egizio',
      zh: '埃及钥匙扣', ja: 'エジプトキーホルダー', ko: '이집트 열쇠고리', ru: 'Египетский брелок'
    },
    category: 'souvenirs',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9e/Egypt_keychain.jpg/400px-Egypt_keychain.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 25, priceEGP_max: 90,
    qualityTip: { ar: 'المعدن أثقل وأجود من البلاستيك', en: 'Metal heavier and better than plastic' },
    negotiationTip: { ar: 'اشتري 5-10 قطع، اطلب خصم', en: 'Buy 5-10, ask for discount' },
    lastUpdated: '2026-12-15'
  },

  // === المنزلية (5 هدايا) ===
  {
    id: 'alabaster-vase',
    name: {
      ar: 'مزهرية المرمر', en: 'Alabaster Vase', es: 'Vaso de alabastro',
      fr: 'Vase en albâtre', de: 'Alabastervasen', it: 'Vaso in alabastro',
      zh: '雪花石膏花瓶', ja: 'アラバスター花瓶', ko: '알라바스터 화병', ru: 'Алабастровая ваза'
    },
    category: 'home',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3c/Alabaster_vase.jpg/400px-Alabaster_vase.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 200, priceEGP_max: 800,
    qualityTip: { ar: 'المرمر الحقيقي بارد للمسة', en: 'Real alabaster cold to touch' },
    negotiationTip: { ar: 'اطلب خصم لو اشتريت زوج', en: 'Ask for discount if buying pair' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'oil-lamp',
    name: {
      ar: 'مصباح زيت فرعونية', en: 'Egyptian Oil Lamp', es: 'Lámpara de aceite egipcia',
      fr: 'Lampe à huile égyptienne', de: 'Ägyptische Öllampe', it: 'Lampada a olio egizia',
      zh: '埃及油灯', ja: 'エジプト油ランプ', ko: '이집트 기름 램프', ru: 'Египетская масляная лампа'
    },
    category: 'home',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7a/Egyptian_oil_lamp.jpg/400px-Egyptian_oil_lamp.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 100, priceEGP_max: 350,
    qualityTip: { ar: 'الفخار اليدوي فيه عيوب صغيرة', en: 'Handmade pottery has small flaws' },
    negotiationTip: { ar: 'اطلب شمعة مع المصباح', en: 'Ask for candle with lamp' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'incense-set',
    name: {
      ar: 'طقم بخور', en: 'Incense Set', es: 'Set de incienso',
      fr: 'Set d\'encens', de: 'Weihrauch-Set', it: 'Set di incenso',
      zh: '香薰套装', ja: 'お香セット', ko: '향 세트', ru: 'Набор благовоний'
    },
    category: 'home',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2b/Egyptian_incense.jpg/400px-Egyptian_incense.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 80, priceEGP_max: 250,
    qualityTip: { ar: 'اللبان الحقيقي له رائحة خشبية', en: 'Real frankincense woody' },
    negotiationTip: { ar: 'اشتري 2-3 طقم كهدايا', en: 'Buy 2-3 sets as gifts' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'perfume-oil',
    name: {
      ar: 'زيت عطري مصري', en: 'Egyptian Perfume Oil', es: 'Aceite de perfume egipcio',
      fr: 'Huile de parfum égyptienne', de: 'Ägyptisches Parfümöl', it: 'Olio profumato egizio',
      zh: '埃及香水油', ja: 'エジプト香水オイル', ko: '이집트 향수 오일', ru: 'Египетское парфюмерное масло'
    },
    category: 'home',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5e/Egyptian_perfume.jpg/400px-Egyptian_perfume.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 120, priceEGP_max: 400,
    qualityTip: { ar: 'الزيت النقي أغلى من المخفف', en: 'Pure oil costs more than diluted' },
    negotiationTip: { ar: 'العبوات الصغيرة أرخص', en: 'Small bottles cheaper' },
    lastUpdated: '2026-12-15'
  },
  {
    id: 'henna-kit',
    name: {
      ar: 'طقم حنة', en: 'Henna Kit', es: 'Kit de henna',
      fr: 'Kit de henné', de: 'Henna-Set', it: 'Kit di henné',
      zh: '海娜套装', ja: 'ヘナキット', ko: '헤나 세트', ru: 'Набор хны'
    },
    category: 'home',
    image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/8f/Henna_kit.jpg/400px-Henna_kit.jpg',
    imageSource: 'Wikimedia Commons',
    priceEGP_min: 60, priceEGP_max: 200,
    qualityTip: { ar: 'الحنة الطبيعية بنية، المقلدة سوداء', en: 'Natural henna brown, fake black' },
    negotiationTip: { ar: 'اطلب معجون إضافي مع الطقم', en: 'Ask for extra paste with kit' },
    lastUpdated: '2026-12-15'
  }
];