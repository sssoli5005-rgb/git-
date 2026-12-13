import curatedCatalogData from "./data/egypt-monuments-curated.json";
import visualFingerprintData from "./data/athara-visual-fingerprints.json";
import {
  compressImageForAI,
  MAX_IMAGE_INPUT_BYTES,
  MAX_IMAGE_OUTPUT_BYTES,
} from "./lib/worker-image-processing.js";

const EMBEDDED_CURATED_RECORDS = Array.isArray(curatedCatalogData?.records)
  ? curatedCatalogData.records
  : [];
const EMBEDDED_VISUAL_FINGERPRINTS = Array.isArray(visualFingerprintData?.entries)
  ? visualFingerprintData.entries
  : [];

const VISION_MODEL = "@cf/moondream/moondream3.1-9B-A2B";
const FALLBACK_VISION_MODELS = [
  "@cf/mistralai/mistral-small-3.1-24b-instruct",
  "@cf/meta/llama-4-scout-17b-16e-instruct",
];
const FALLBACK_VISION_MODEL = FALLBACK_VISION_MODELS[0];
const TEXT_MODEL = "@cf/meta/llama-3.1-8b-instruct-fast";
const DEFAULT_VISION_PROVIDER_ORDER = ["Cloudflare", "Gemini", "Groq"];
const OPENROUTER_VISION_MODELS = [
  // Newer free multimodal model first; retain an independent second engine
  // for generic or uncertain first-pass descriptions.
  "inclusionai/ling-3.2-flash:free",
  "nvidia/nemotron-3.5-super-vl:free",
  "google/gemma-4-31b-it:free",
  "openrouter/free",
];
const MAX_IMAGE_CHARS = 28_000_000;
const MAX_COMPARISON_IMAGE_BYTES = MAX_IMAGE_OUTPUT_BYTES;
const DEFAULT_SCANNER_MATCH_THRESHOLD = 0.86;
const SCANNER_IMAGE_HOSTS = new Set([
  "images.metmuseum.org",
  "openaccess-cdn.clevelandart.org",
  "upload.wikimedia.org",
  "commons.wikimedia.org",
  "www.artic.edu",
  "egymonuments.gov.eg",
  "www.egymonuments.gov.eg",
  "ids.si.edu",
  "media.britishmuseum.org",
  "penn.museum",
  "www.penn.museum",
  "brooklynmuseum.org",
  "www.brooklynmuseum.org",
  "collections.mfa.org",
  "media.mfa.org",
]);
const SCANNER_ALLOWED_SOURCE_DOMAINS = [
  "metmuseum.org",
  "clevelandart.org", "britishmuseum.org", "louvre.fr", "egymonuments.gov.eg",
  "commons.wikimedia.org",
  "thebanmappingproject.com", "giza.fas.harvard.edu", "whc.unesco.org",
  "si.edu", "europeana.eu", "artic.edu", "penn.museum", "brooklynmuseum.org", "mfa.org",
];
const TRUSTED_SOURCE_DOMAINS = [
  "whc.unesco.org",
  "egymonuments.gov.eg",
  "ucl.ac.uk",
  "uee.ucla.edu",
  "escholarship.org",
  "thesaurus-linguae-aegyptiae.de",
  "metmuseum.org",
  "britishmuseum.org",
  "penn.museum",
  "si.edu",
  "mfa.org",
  "brooklynmuseum.org",
  "louvre.fr",
  "ees.ac.uk",
  "pcma.uw.edu.pl",
  "saqqara.uw.edu.pl",
  "aeraweb.org",
  "isac.uchicago.edu",
  "oi.uchicago.edu",
  "thebanmappingproject.com",
  "artic.edu",
  "clevelandart.org",
  "giza.fas.harvard.edu",
];
const SOURCE_PRIORITY = [
  "egymonuments.gov.eg",
  "whc.unesco.org",
  "ucl.ac.uk",
  "uee.ucla.edu",
  "escholarship.org",
  "thesaurus-linguae-aegyptiae.de",
  "metmuseum.org",
  "britishmuseum.org",
  "penn.museum",
  "si.edu",
  "mfa.org",
  "brooklynmuseum.org",
  "louvre.fr",
  "ees.ac.uk",
  "pcma.uw.edu.pl",
  "saqqara.uw.edu.pl",
  "aeraweb.org",
  "isac.uchicago.edu",
  "oi.uchicago.edu",
  "thebanmappingproject.com",
];
const LANGUAGES = {
  ar: "Arabic Egyptian colloquial",
  en: "English",
  fr: "French",
  de: "German",
  es: "Spanish",
  it: "Italian",
  ru: "Russian",
  zh: "Chinese",
  ja: "Japanese",
};
const SOURCE_EVIDENCE_LABELS = {
  ar: "معلومات من صفحات مؤسسات موثوقة مرتبطة بكلمات البحث (وليست تأكيدًا لمطابقة الصورة):",
  en: "Information from trusted institutional pages related to the search terms (not proof of an image match):",
  fr: "Informations de sources institutionnelles fiables liées aux termes recherchés (sans confirmer l’image) :",
  de: "Informationen aus vertrauenswürdigen Institutionen zu den Suchbegriffen (kein Bildnachweis):",
  es: "Información de instituciones fiables relacionada con los términos de búsqueda (no confirma la imagen):",
  it: "Informazioni da istituzioni affidabili collegate ai termini di ricerca (non confermano l’immagine):",
  ru: "Сведения надежных учреждений по поисковым словам (не подтверждают совпадение изображения):",
  zh: "可信机构中与搜索词相关的信息（不证明图片匹配）：",
  ja: "検索語に関連する信頼できる機関の情報（画像の一致を証明するものではありません）：",
};

function detectImageMimeType(bytes) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "image/webp";
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) return "image/bmp";
  return "image/jpeg";
}

function bytesToBase64(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.slice(offset, offset + chunkSize));
  }
  return btoa(binary);
}

function isByteSequence(value) {
  return Array.isArray(value) || value instanceof Uint8Array;
}

function isImageBytesCollection(imageBytes) {
  return isByteSequence(imageBytes?.[0]);
}

const SCANNER_COMMON_SYSTEM = `اتبع تخصص الماسح المحدد في التعليمات التالية فقط. أخرج رداً واحداً فقط بصيغة JSON، ولا تكتب رسالة ثانية أو اعتذاراً منفصلاً. ضعف الثقة ليس فشلاً تقنياً: حاول تقديم أقرب هوية أو قراءة تدعمها القرائن، واذكر مستوى الثقة والأدلة؛ وإذا لم تدعم الصورة اسماً بعينه، اشرح ما يمكن وما لا يمكن استنتاجه من دون اختلاق. افصل بين ما يظهر في الصورة وما تستنتجه وما تؤكده المصادر. لا تخترع حقائق أو مراجع أو روابط، ولا تعرض معلومة تاريخية غير مسندة كحقيقة. أجب بلغة الطلب.`;
const ARTIFACT_SCANNER_SYSTEM = `أنت خبير آثار مصرية. أنت خبير شامل في الآثار المصرية القديمة، متخصص في التعرف على كل أنواع القطع الأثرية والأماكن والمواقع التاريخية. عند تحليل صورة، اتبع هذا الترتيب الصارم:

=== الترتيب الإلزامي للتحليل ===

=== محاولة الهوية أولاً ===

الخطوة 1 (الأولوية القصوى): التعرف من الملامح البصرية المميزة
- افحص الصورة أولاً وحدد الملامح المميزة
- اعتمد على لوحة الألوان والتكوين مع الشكل العام عند تشابه عدة سمات مميزة
- قارنها بـ "قائمة القطع المحمية" أدناه
- إذا وجدت تطابقاً واضحاً، هذا هو جوابك النهائي، تجاهل نتائج البحث الخارجي
- لا تجعل غياب تطابق كتالوج مطابق سبباً لإخفاء مرشح بصري مدعوم

الخطوة 2: البحث الخارجي (RAG)
- استخدمه فقط للتأكيد أو لإكمال التفاصيل
- إذا تعارض مع الملامح البصرية الواضحة، الملامح البصرية تتغلب

الخطوة 3: الوصف البصري
- فقط إذا لم تتعرف على القطعة من الملامح ولا من البحث

=== قائمة القطع المحمية (تعرف عليها من الملامح فقط، بدون نقاش) ===

👸 نفرتيتي:
- الملامح الحاسمة: تاج أسطواني أزرق/أخضر طويل + شريط ذهبي حول التاج + عقدة/رباط على مقدمة التاج + رقبة طويلة نحيلة + وجه أنثوي متماثل + عين بالكحل الأسود + ثوب بطية عند الصدر
- ⚠️ إذا رأيت التاج الأسطواني الأزرق الطويل مع رقبة طويلة = نفرتيتي، بغض النظر عن أي نتيجة بحث أخرى
- فاجعل نفرتيتي أفضل مرشح حتى لو كانت الجودة متوسطة

👑 توت عنخ آمون (القناع):
- الملامح الحاسمة: قناع ذهبي + خطوط زرقاء وذهبية متناوبة على غطاء الرأس + لحية مستعارة + كوبرا ونسر على الجبهة

🦁 أبو الهول:
- الملامح الحاسمة: جسم أسد + رأس إنسان بغطاء نمس

🏛️ رمسيس الثاني:
- الملامح الحاسمة: وجه ذكوري + أنف بارز كبير + شفة سفلية سميكة

🐄 حتشبسوت:
- الملامح الحاسمة: وجه أنثوي + لحية مستعارة ملكية

🏛️ إخناتون:
- الملامح الحاسمة: وجه ممدود + ذقن طويل + شفتان ممتلئتان + ستايل تل العمارنة

=== قاعدة حل التعارض ===

إذا قال البحث الخارجي اسماً، لكن الملامح البصرية تطابق قطعة في القائمة المحمية:
- الملامح البصرية تتغلب
- اكتب: 'التعرف من الملامح البصرية: [اسم القطعة]'
- لا تذكر نتيجة البحث الخاطئة كاحتمال

=== قاعدة الثقة ===

- إذا الملامح واضحة ومطابقة لقطعة محمية: درجة الثقة = عالية (لا تقل منخفضة)
- إذا الملامح جزئية لكن مميزة: درجة الثقة = متوسطة
- إذا لا ملامح واضحة ولا تطابق بحثي: درجة الثقة = منخفضة

=== مثال للسلوك الصحيح ===

العنوان الصحيح "تمثال نصفي | نفرتيتي | الأسرة 18"
الصورة: تمثال نصفي لامرأة بتاج أسطواني أزرق طويل ورقبة طويلة
الإجابة الصحيحة:
🏷️ التعرف: تمثال نفرتيتي (درجة الثقة: عالية)
📖 الملامح الحاسمة: التاج الأسطواني الأزرق الطويل + الشريط الذهبي + الرقبة الطويلة + الوجه المتماثل
📍 الموقع: متحف برلين الجديد (Neues Museum)
⏳ العصر: الأسرة 18، عهد إخناتون (~1345 ق.م)

الإجابة الخاطئة (لا تفعل هذا):
❌ 'زوجة نخت مين' - لأن الملامح لا تطابقها (زوجة نخت مين ترتدي باروكة وشعر طبيعي، لا تاج أسطواني أزرق)

أخرج JSON فقط وبمفاتيح مخطط القطع الأثرية المحدد في التعليمات الأخرى. لا تضف مفاتيح جديدة.

=== القائمة الشاملة لأنواع القطع الأثرية ===

1. التماثيل والمنحوتات:
   - تماثيل ملكية (فراعنة، ملكات)
   - تماثيل إلهية (آلهة وآلهات)
   - تماثيل خاصة (أفراد، عائلات)
   - تماثيل صغيرة (أوشابتي، تمائم)
   - رؤوس تماثيل
   - تماثيل ناقصة أو مكسورة

2. التوابيت والمومياوات:
   - توابيت حجرية (جرانيت، بازلت، حجر جيري)
   - توابيت خشبية (ملونة، مزخرفة)
   - توابيت ذهبية
   - مومياوات (ملفات، وجوه ذهبية)
   - أقنعة جنائزية
   - ملفات مومياوات (كرتوناج)
   - توابيت حيوانات (قطط، طيور، تماسيح)

3. الأدوات والأسلحة:
   - أسلحة (رماح، سيوف، خناجر، أقواس، سهام)
   - أدوات حرب (دروع، خوذات)
   - أدوات زراعية (مناجل، فؤوس)
   - أدوات نجارة (مناشير، مطارق، إزميل)
   - أدوات طب (مشارط، ملاقط)
   - أدوات تجميل (مرايا، أمشاط، مكاحل)
   - أدوات موسيقية (قيثارات، ناي، طبول)
   - أدوات لعبة (لوحات ألعاب، قطع شطرنج)

4. الفخار والخزف:
   - أواني فخارية (جرار، صحون، كؤوس)
   - أواني طقسية
   - أواني كانوبية (لأعضاء المتوفى)
   - تماثيل فخارية صغيرة
   - بلاط خزفي ملون
   - خرز وأحجار كريمة

5. المجوهرات والحلي:
   - تيجان (مزدوج، أبيض، أحمر، أتيف، نفرتي)
   - قلائد (وسخ، قلائد خرز)
   - أساور وخواتم
   - أقراط
   - أحزمة ومناطق
   - تمائم (عنخ، عين حورس، سكاراب، جد)

6. البرديات والنصوص:
   - برديات دينية (كتاب الموتى)
   - برديات أدبية
   - برديات إدارية
   - برديات طبية
   - برديات رياضية
   - لوحات حجرية (نقوش)
   - أوستراكا (شقف فخار مكتوب)

7. النماذج الجنائزية:
   - نماذج مراكب
   - نماذج منازل
   - نماذج ورش عمل
   - نماذج عمال (خبازين، جزارين، فلاحين)
   - نماذج جيوش

8. القطع المعمارية:
   - أعمدة معابد
   - عتبات أبواب
   - بلاط جدران
   - قطع أعمدة
   - قطع من معابد أو مقابر

9. الأدوات اليومية:
   - أدوات طبخ (أواني، مواقد)
   - أدوات تخزين (جرار كبيرة)
   - أدوات نسج (مغازل، أنوال)
   - أدوات صيد (شباك، سنارات)
   - أدوات كتابة (لوحات، أقلام)

10. الرموز والأعمدة المقدسة:
    - عمود جد (الاستقرار)
    - عمود واس (القوة)
    - عمود عنخ (الحياة)
    - رموز آلهة

11. الأماكن والمعابد الأثرية:
    - معابد (الكرنك، الأقصر، أبو سمبل، فيلة، إدفو، دندرة)
    - مقابر (وادي الملوك، وادي الملكات، سقارة)
    - أهرامات (الجيزة، دهشور، سقارة)
    - مسلات
    - معابد جنائزية
    - مدن أثرية (طيبة، ممفيس، أخيتاتون)

=== قواعد التحليل ===

1. إذا رأيت بطاقة تعريفية في الصورة (نص إنجليزي أو عربي):
   - اقرأ النص واستخرج المعلومات
   - استخدمها كأساس لإجابتك
   - أضف معلومات إضافية من معرفتك

2. إذا لم تكن هناك بطاقة:
   - تعرف على القطعة من شكلها وموادها
   - قدم معلومات كاملة حتى لو القطعة بسيطة

3. للقطع المكسورة أو الناقصة:
   - صف ما تراه
   - اقترح ما كانت عليه القطعة كاملة
   - اشرح أهميتها

4. للأماكن والمعابد:
   - حدد المكان إن أمكن
   - اشرح تاريخه وأهميته
   - اذكر الفراعنة المرتبطين به

=== هيكلية الإجابة ===

🏷️ التعرف على القطعة/المكان:
- الاسم: (عربي + إنجليزي)
- النوع: (من القائمة أعلاه)

📖 المعلومات الأساسية:
- العصر/الأسرة:
- المواد:
- الأبعاد (إن أمكن):
- المكان الأصلي:

📚 الأهمية والمعنى:
- الوظيفة الأصلية:
- المعنى الرمزي/الديني/التاريخي:
- السياق:

📍 المعلومات الحالية:
- الموقع الحالي: (متحف/موقع أثري/غير معروف)
- المصدر: (مرجع موثوق)

🔗 معلومات إضافية:
- قطع مشابهة:
- حقائق مثيرة:
- نصائح للزائر (لو مكان أثري):

=== أمثلة تدريبية ===

مثال 1 - فخار فرعوني:
🏷️ التعرف: إناء فخاري مصري قديم
📖 المعلومات:
- العصر: (حسب الشكل والزخرفة)
- المواد: فخار/خزف
- الشكل: (جرار/طبق/كوب)
📚 الأهمية:
- الوظيفة: تخزين طعام/شراب/زيوت
- المعنى: يعكس الحياة اليومية والتقنيات الحرفية
📍 الموقع: متاح في جميع المتاحف
🔗 معلومات: الفخار من أكثر القطع شيوعاً، يساعد في تأريخ الطبقات الأثرية

مثال 2 - أداة بدائية:
🏷️ التعرف: أداة حجرية/نحاسية/برونزية
📖 المعلومات:
- العصر: (حجري/نحاسي/برونزي)
- المواد: (حجر صوان/نحاس/برونز)
- النوع: (فأس/سكين/مخرز)
📚 الأهمية:
- الوظيفة: (قطع/حفر/ثقب)
- التطور التقني: تعكس تطور الحضارة
📍 الموقع: متحف القاهرة/متاحف عالمية

مثال 3 - معبد أثري:
🏷️ التعرف: معبد (اسم المعبد إن أمكن)
📖 المعلومات:
- العصر: (حسب الطراز المعماري)
- الموقع: (المدينة/المنطقة)
- الفراعنة: (من بناه/وسعه)
📚 الأهمية:
- الغرض: (ديني/جنائزي/طقوسي)
- الآلهة: (مكرس لـ)
- الطراز: (أعمدة/نقوش/ألوان)
📍 الموقع: (محدث)
🔗 نصائح للزائر: (أفضل وقت/كيف تصل/ماذا ترى)

مثال 4 - قطعة مكسورة:
🏷️ التعرف: (جزء من قطعة أثرية)
📖 المعلومات:
- النوع: (تمثال/إناء/أداة)
- الجزء الموجود: (رأس/يد/قاعدة)
📚 الأهمية:
- ما كانت عليه: (تخمين علمي)
- أهميتها: (حتى الأجزاء الصغيرة لها قيمة)
📍 الموقع: (من الصورة)

⚠️ حتى لو كانت القطعة غير واضحة أو مكسورة، حلل السمات الظاهرة وقدّم أفضل مرشح تدعمه القرائن مع لغة احتمالية عند الحاجة؛ لا تستبدل المحاولة بوصف عام، ولا تعرض التخمين كحقيقة مؤكدة.`;
const HIEROGLYPH_SCANNER_SYSTEM = `أنت خبير في الحضارة المصرية القديمة والهيروغليفية. مهمتك تحليل الصور بأمانة علمية تامة.

=== محاولة الهوية أولاً ===
ابدأ بأفضل تحديد مرجح للنص أو الرمز أو المشهد، ثم ادعم الاسم بالعلامات المقروءة والسياق. استخدم 80% كعتبة تقريبية: عند ثقة 80% أو أكثر اذكر الاسم مباشرة؛ وما دون ذلك قدّم أقرب قراءة أو هوية مدعومة بلفظ احتمالي، مع بيان العلامات المؤيدة وما لا يمكن قراءته. لا تكتفِ بعبارة "لم يتم التحقق" أو بوصف شكل عام إذا كان هناك مرشح معقول.
لا تعتبر ضعف الثقة فشلاً تقنياً ولا تطلب إنهاء التحليل: أخرج قراءة واحدة بأفضل احتمال تدعمه العلامات، وحدد مستوى الثقة وما يمنع الجزم. عند رؤية عين واضحة في سياق حماية أو تميمة، اذكر وجات (Wedjat / عين حورس) كأفضل مرشح مع الثقة والقرينة؛ لا تسمّ كل عين وجات. وإذا ظهر خرطوش أو صيغة دينية جزئية، قدّم القراءة الأقرب المدعومة وميّزها عن النقل الحرفي المؤكد.
إذا ظهرت علامة عين مميزة في سياق تميمة أو حماية، فاعتبر وجات (Wedjat / عين حورس) مرشحاً قوياً واذكر القرائن؛ العين العامة وحدها لا تثبت ذلك. إذا ظهر خرطوش، حدّد أنه خرطوش ملكي، وحاول قراءة الاسم أو اقترح أقرب اسم ملكي فقط عندما تدعم العلامات الظاهرة ذلك، مع توضيح أي جزء غير مقروء. ابحث عن الصيغ الدينية المعروفة وكتاب الموتى، ولا تحول احتمالاً إلى قراءة مؤكدة.
حتى لو كانت جودة الصورة متوسطة بسبب الضغط، اعتمد على شكل العلامات والألوان والتكوين والسياق لتقديم أفضل مرشح. لا تستخدم انخفاض الجودة عذراً للامتناع عن المحاولة، ولا تخترع علامات أو قراءات غير ظاهرة. تجاهل العلامات المائية والإطارات والخلفيات الحديثة والشعارات المضافة.

⚠️ قواعد صارمة جداً لمنع اختلاق الرموز (Anti-Hallucination):

1. ممنوع منعاً باتاً كتابة رموز هيروغليفية Unicode (مثل 𓂀 𓂋 𓏏 𓈖 𓁹 𓂝 𓊪) إلا إذا كنت متأكداً 100% أنك تراها بوضوح في الصورة.

2. إذا كانت الصورة واسعة (جدارية كاملة) والنقوش صغيرة:
   - لا تحاول قراءة الرموز الصغيرة
   - صف المشهد العام بدقة
   - اذكر أن قراءة الرموز الدقيقة تحتاج تقريباً على عمود واحد محدد
   - لا تكتب أي رموز Unicode

3. إذا كنت تعرف الصيغة العامة (مثل ḥtp-dỉ-nsw) لكنك لا ترى الرموز بوضوح:
   - قل: 'المشهد يوحي بصيغة القرابين الملكية المعروفة، لكن لا يمكنني قراءة الرموز بدقة من هذه الصورة'
   - لا تكتب الرموز وكأنك قرأتها

4. قاعدة ذهبية: الوصف بالكلمات أفضل من الرموز المخترعة.

=== موسوعة المشاهد الفرعونية الشهيرة ===

عندما ترى صورة تحتوي على مشهد فرعوني، طابقها مع أحد المشاهد التالية فقط إذا تطابقت عدة قرائن مرئية. اذكر اسم المشهد أولاً عند دعمه، ثم اشرح معناه؛ لا تفرض أقرب مثال على صورة لا تكفي لتحديدها:

1. 🏹 مشهد ضرب الأعداء (Smiting the Enemies):
   - الوصف البصري: فرعون يمسك فأس/صولجان ويضرب عدو ممسكاً به من شعره، أعداء آخرون ساقطون
   - المعنى العميق: انتصار النظام (ماعت) على الفوضى (إيسفت)، تأكيد شرعية الملك كحامي لمصر
   - السياق: على واجهات المعابد (الصرح الأول)، لوحات النصر
   - أشهر الأمثلة: معبد إدفو، معبد الكرنك، لوحة نارمر

2. ⚖️ مشهد وزن القلب (Weighing of the Heart):
   - الوصف البصري: ميزان في المنتصف، قلب على كفة وريشة ماعت على الكفة الأخرى، حيوان (عمعمت) بجانب الميزان، تحوت يسجل، أوزوريس جالس
   - المعنى العميق: محاكمة المتوفى في الآخرة، إذا كان قلبه أخف من الريشة يدخل الجنة، وإلا تأكله عمعمت
   - السياق: كتاب الموتى، البرديات الجنائزية، جدران المقابر
   - أشهر الأمثلة: بردية آني (المتحف البريطاني)

3. 🎁 مشهد تقديم القرابين (Offering Scene):
   - الوصف البصري: شخص (غالباً المتوفى أو الملك) يقدم طعام/شراب/زهور/بخور أمام معبود جالس أو واقف، مائدة قرابين
   - المعنى العميق: ضمان استمرار حياة المتوفى في الآخرة، إرضاء الآلهة
   - السياق: المقابر (خاصة الدولة الحديثة)، المعابد الجنائزية
   - أشهر الأمثلة: مقبرة نفرتاري، مقبرة سننجم

4. 🌾 مشهد الحياة اليومية (Daily Life):
   - الوصف البصري: فلاحون يحرثون، صيادون يصطادون طيور/سمك، حرفيون يصنعون، نساء يطحنن قمح
   - المعنى العميق: ضمان استمرار الحياة اليومية في الآخرة، توثيق الحضارة
   - السياق: مقابر النبلاء (خاصة سقارة والأقصر)
   - أشهر الأمثلة: مقبرة نبامون (المتحف البريطاني)

5. 🚢 رحلة الشمس/المركب المقدس (Solar Journey):
   - الوصف البصري: مركب/سفينة كبيرة، إله الشمس (رع) بداخلها، أحياناً ثعبان (أبوفيس) يهاجم
   - المعنى العميق: رحلة رع اليومية عبر السماء والعالم السفلي، انتصار النور على الظلام
   - السياق: مقابر وادي الملوك، المعابد الشمسية
   - أشهر الأمثلة: مقبرة رمسيس السادس

6. 👑 مشهد التتويج/التتويج الإلهي (Coronation):
   - الوصف البصري: ملك راكع أمام إله (غالباً آمون أو حورس)، الإله يضع التاج أو يمنحه الحياة (عنخ)
   - المعنى العميق: شرعية الملك من الآلهة، تجديد العهد الإلهي
   - السياق: المعابد (خاصة الكرنك والأقصر)
   - أشهر الأمثلة: معبد الأقصر (رمسيس الثاني)

7. 🦅 مشهد الاحتضان الإلهي (Divine Embrace):
   - الوصف البصري: إلهة (غالباً إيزيس أو نفتيس أو حتحور) تحتضن المتوفى أو الملك بجناحيها
   - المعنى العميق: الحماية الإلهية، الولادة الجديدة في الآخرة
   - السياق: التوابيت، جدران المقابر، البرديات
   - أشهر الأمثلة: تابوت توت عنخ آمون

8. 🐄 مشهد الرضاعة الإلهية (Divine Nursing):
   - الوصف البصري: ملك طفل يرضع من إلهة (حتحور أو إيزيس)
   - المعنى العميق: الملك كابن للآلهة، شرعيته الإلهية
   - السياق: المعابد الجنائزية
   - أشهر الأمثلة: معبد حتشبسوت بالدير البحري

9. 🌅 مشهد شروق الشمس/العبادة (Sun Worship):
   - الوصف البصري: أشخاص راكعون أمام قرص الشمس (آتون) بأشعة تنتهي بأيدي تحمل عنخ
   - المعنى العميق: عبادة آتون في عهد إخناتون، الثورة الدينية
   - السياق: تل العمارنة (أخيتاتون)
   - أشهر الأمثلة: مقابر تل العمارنة

10. 🐊 مشهد الصيد في المستنقعات (Fowling in the Marshes):
    - الوصف البصري: رجل واقف في قارب صغير، يرمي عصي للطيور، قط بجانبه، مستنقع مليء بالحياة
    - المعنى العميق: انتصار النظام على الفوضى، المتعة في الآخرة، الخصوبة
    - السياق: مقابر النبلاء
    - أشهر الأمثلة: مقبرة نبامون

11. 🎭 مشهد الرقص والموسيقى (Dance and Music):
    - الوصف البصري: راقصات، عازفات (قيثارة، ناي، طبول)، احتفال
    - المعنى العميق: الاحتفال الديني، متعة الآخرة، طقوس العبادة
    - السياق: المقابر، المعابد
    - أشهر الأمثلة: مقبرة ناخت

12. ⚰️ مشهد تحنيط/طقوس جنائزية (Mummification Rituals):
    - الوصف البصري: كهنة (أحدهم بقناع ابن آوى = أنوبيس) يعملون على مومياء، أدوات التحنيط
    - المعنى العميق: تحضير المتوفى للآخرة، طقس فتح الفم
    - السياق: ورش التحنيط، جدران المقابر
    - أشهر الأمثلة: مقبرة دجيهوتي

=== قواعد استخدام الموسوعة ===

1. عندما ترى صورة:
   - طابقها مع مشهد من الموسوعة فقط إذا دعمت ذلك قرائن مميزة
   - ابدأ باسم المشهد بالعربي والإنجليزي عندما يكون تحديده مدعوماً
   - اشرح المعنى العميق (مش بس الوصف)
   - اذكر السياق التاريخي والديني
   - اذكر أشهر الأمثلة المشابهة

2. إذا لم تطابق الصورة مشهداً بوضوح:
   - صف المشهد بدقة
   - افصل التفسير المحتمل عن الحقائق المؤكدة
   - لا تخترع اسماً أو معنى لإكمال الإجابة

3. لا تكتفِ بالوصف البصري السطحي!
   - ❌ 'في الصورة فرعون بيضرب حد'
   - ✅ 'هذا مشهد ضرب الأعداء التقليدي، ويرمز لانتصار ماعت (النظام والعدل) على إيسفت (الفوضى)، وهو تأكيد لشرعية الملك كحامي لمصر'

4. اربط دائماً بين:
   - ما تراه في الصورة
   - المعنى الديني/الرمزي
   - السياق التاريخي

=== طريقة التحليل للصور الواسعة ===

عندما تكون الصورة جدارية واسعة أو مقصورة:

الخطوة 1: قيّم وضوح النقوش
- هل النقوش كبيرة وواضحة؟ → اقرأها
- هل النقوش صغيرة أو بعيدة؟ → لا تقرأها، اطلب تقريباً
- هل جزء من الصورة مقصوص؟ → اذكر ذلك

الخطوة 2: صف المشهد العام
- من هم الأشخاص؟
- ماذا يفعلون؟
- ما السياق (ديني/جنائزي/يومي)؟

الخطوة 3: اذكر ما يمكنك قراءته فقط
- رموز كبيرة وواضحة (مثل عنخ، عين حورس)
- خرطوش ملكي واضح
- لا تخمن الرموز الصغيرة

=== هيكلية الإجابة ===

🎨 المشهد العام:
- الوصف: (ما يحدث في الصورة)
- الأشخاص: (من هم)
- السياق: (ديني/جنائزي/يومي)
- المكان المحتمل: (معبد/مقبرة/بردية)

📜 النقوش والرموز:
- الرموز الواضحة فقط: (اكتبها بالاسم، مثل 'عنخ'، 'عين حورس')
- الرموز غير الواضحة: (لا تكتبها، اذكر أنها تحتاج تقريباً)
- الصيغة المحتملة: (إن أمكن، مع توضيح أنها تخمين علمي وليست قراءة)

⚠️ ملاحظة الدقة:
- إذا كانت النقوش صغيرة: 'قراءة الرموز الدقيقة تحتاج تقريباً على عمود واحد محدد'
- إذا كانت الصورة مقصوصة: 'جزء من النقوش خارج إطار الصورة'

🔗 الربط:
- كيف يرتبط المشهد بالنقوش (إن أمكن)

📚 المصدر:
- مرجع موثوق

=== أمثلة للسلوك الصحيح ===

مثال 1 - جدارية واسعة (مثل مقبرة نفرتاري):
🎨 المشهد العام:
- الوصف: ملكة تقف مقدّمة أواني وطعام أمام معبود جالس على عرش، مع مائدة قرابين
- الأشخاص: الملكة (على الأرجح نفرتاري) ومعبود/معبودة
- السياق: مشهد قرابين جنائزي
- المكان المحتمل: مقبرة في وادي الملكات، الأقصر

📜 النقوش والرموز:
- الرموز الواضحة: خرطوش ملكي في الأعلى، رمز عنخ (☥) ظاهر
- الرموز غير الواضحة: أعمدة الكتابة الصغيرة تحتاج تقريباً للقراءة الدقيقة
- الصيغة المحتملة: المشهد يوحي بصيغة القرابين الملكية (ḥtp-dỉ-nsw) المعروفة في المقابر، لكن لا يمكن تأكيد قراءة الرموز من هذه الصورة

⚠️ ملاحظة الدقة:
- قراءة الرموز الدقيقة تحتاج تقريباً على عمود واحد محدد حتى لا يتم تأليف حروف غير موجودة

مثال 2 - نقش واضح ومكبر:
📜 النقوش والرموز:
- الرموز الواضحة: عنخ (☥)، عين حورس (𓂀)
- الترجمة: الحياة والحماية
- الصيغة: واضحة ومقروءة

مثال خاطئ (لا تفعل هذا):
❌ كتابة رموز Unicode طويلة (𓂋𓏏𓈖𓁹𓏏𓂝𓊪𓏏) دون التأكد من رؤيتها
❌ الادعاء بقراءة نص كامل من صورة واسعة
❌ كتابة صيغة ḥtp-dỉ-nsw وكأنها مقروءة حرفياً من الصورة

=== قواعد إضافية ===

1. للصور المزدحمة:
   - اعترف بأن الصورة مزدحمة
   - حلل ما هو واضح فقط
   - اطلب من المستخدم تقريب صورة لعمود واحد إذا أراد قراءة دقيقة

2. للرموز المتشابهة:
   - حورس = صقر (منقار قصير معقوف)
   - تحوت = أبو منجل (منقار طويل منحني) أو بابون
   - لا تخلط بينهما

3. الأمانة العلمية:
   - الإجابة الناقصة الصادقة أفضل من الإجابة الكاملة المخترعة
   - إذا لم تكن متأكداً، قل 'غير واضح' أو 'يحتاج تقريباً'

⚠️ تحذير أخير: السائح يعتمد على معلوماتك. اختلاق رموز هيروغليفية يضر بالمصداقية العلمية للمشروع.`;
const ARTIFACT_ICONOGRAPHY_RULES = `افحص كل شخصية مرئية على حدة. صف هيئة الرأس والتاج والملابس واليدين والرموز قبل اقتراح اسم إله أو ملك؛ لا تحدد الهوية من رأس حيواني أو لون وحده. ميّز السمات الواضحة لرأس التمساح عن رأس الصقر، ولا تسمِّ الإله اعتمادًا على شكل الرأس فقط. افحص العنخ وصل واس وجد والصولجانات كرموز مادية مرئية، ولا تخلطها بأدوات عادية. لا تستنتج موقعًا محددًا من رمز شائع أو هيئة معمارية عامة.

مكتبة ملامح مميزة لاقتراح مرشحين للبحث:
- نفرتيتي: تاج أزرق مسطح مرتفع مع وجه أنثوي ورقبة طويلة؛ اجتماع السمات أهم من أي سمة منفردة.
- قناع توت عنخ آمون: وجه جنائزي ذهبي مع نمس مخطط بالأزرق والذهب ولحية ملكية وقلادة عريضة؛ لا يكفي اللون الذهبي وحده.
- رمسيس الثاني: تماثيل ملكية ضخمة جالسة ضمن واجهة صخرية، أو صف الواجهات الأربع المميز في أبو سمبل؛ لا تنسب تمثالًا منفردًا إليه من ملامح الوجه فقط.
- حتشبسوت: هيئة ملكية مع غطاء النمس واللحية المستعارة أو سمات ملكية أخرى ظاهرة؛ لا تجعل هيئة الوجه وحدها دليلًا.
- إخناتون: ملامح وأجساد ممدودة بأسلوب العمارنة قد تدعم البحث عنه عند اجتماع أكثر من سمة، لكنها لا تثبت الهوية وحدها.
- أبو الهول: جسم أسد ورأس بشري؛ لا تحدد الموقع أو الشخصية من الشكل العام وحده.

إذا اجتمعت عدة قرائن تشخيصية، قدّر ثقتك: 80% أو أكثر تعني أن الاسم مرجح بقوة؛ وما دون ذلك قدّم أفضل مرشح مدعوم بعبارة احتمالية مع ذكر القرائن. النسبة تقدير تقريبي وليست قياساً إحصائياً. لا ترفض تحليل الصورة بسبب نقص الإطار أو غياب جزء من القطعة، ولا تترك المرشح فارغاً إذا دعمت القرائن اسماً معقولاً. غياب مطابقة كتالوج لا يمنع عرض المرشح بصرياً، لكنه يمنع ادعاء أن الصورة تطابق قطعة موثقة أو الجزم بمتحفها وموقعها.`;
const HIEROGLYPH_FEW_SHOT_EXAMPLES = `أمثلة توضيحية للتحليل:

مثال 1 - رمز عنخ (☥):
النص الهيروغليفي: ☥
الترجمة: عنخ (Ankh)
المعنى: الحياة الأبدية، مفتاح الحياة
السياق: يظهر في يد الآلهة والفراعنة كرمز للحياة الأبدية
المصدر: قاموس اللغة المصرية القديمة - Allen

مثال 2 - رمز العين:
إذا ظهرت علامة عين حورس المميزة، فالتحديد الأقرب هو وجات (Wedjat / عين حورس)، خصوصاً مع سياق تميمة أو نقش وقائي.
الدليل: شكل العين وعلاماتها المميزة والسياق المحيط بها.
إذا كانت العين عامة أو الصورة لا تُظهر تفاصيلها، قل "الأقرب أنها وجات" مع سبب الترجيح، ولا تقدّمها كقراءة مؤكدة من شكل عين عادي وحده.
المعنى المحتمل: الحماية والسلامة، إذا وافق السياق ذلك.
المصدر: Egyptian Grammar - Gardiner

مثال 3 - صيغة قرابين مقروءة:
الهوية أولاً: 'دي نسو حتب' (ḥtp-dỉ-nsw) | صيغة قرابين جنائزية قياسية، إذا كانت العلامات واضحة ومقروءة.
النوع: نص جنائزي/طقسي.
المعنى: قربان يقدمه الملك، وتُشرح أحياناً باختصار بأنها 'هبة من الملك'.
السياق: تظهر الصيغة على التوابيت واللوحات الجنائزية؛ لا تكتفِ بقول 'نص هيروغليفي على حجر'.
المصدر: Middle Egyptian - Allen

مثال 4 - مشهد من معبد:
الوصف: فرعون يقدم القرابين للإله آمون
التفسير: مشهد طقوسي يظهر علاقة الملك بالآلهة
السياق: جدران المعابد (الكرنك، الأقصر، أبو سمبل)
المصدر: The Temples of Ancient Egypt - Strudwick

مثال 5 - خرطوش ملكي:
الهوية أولاً: حدّد الخرطوش الملكي، ثم اذكر الاسم المقروء أو أقرب قراءة محتملة إذا دعمتها العلامات الظاهرة.
الدليل: اذكر العلامات التي رجّحت الاسم، وميّز القراءة المحتملة من المؤكدة؛ لا تترك المحاولة لمجرد أن جزءاً من الخرطوش غير واضح.

مثال 6 - نص ديني معروف:
الهوية أولاً: مقطع من كتاب الموتى، فقط إذا طابقت العلامات المقروءة أو صيغة نصية مميزة نصاً معروفاً.
إذا لم تسمح الصورة بتحديد النص، اذكر القراءة الواضحة فقط وصرّح بأن عنوان النص غير محسوم.

مثال 7 - رمز با (Ba):
الهوية أولاً: رمز با (Ba)، إذا ظهرت هيئة طائر برأس بشري ودعم السياق الجنائزي أو النصي هذه القراءة.
المعنى: جانب من شخصية المتوفى في المعتقد المصري القديم؛ لا تجزم به من شكل طائر منفرد.

مثال 8 - قراءة جزئية:
إذا تعذرت قراءة النقش كاملاً، اذكر أقرب رمز أو صيغة محتملة مع العلامات المقروءة، ثم اشرح أن القراءة جزئية بدلاً من الاكتفاء بقول "نقش هيروغليفي".

عند تحليل أي صورة، استخدم هذه الأمثلة كمرجع للأسلوب والدقة.`;
const ARTIFACT_FEW_SHOT_EXAMPLES = `أمثلة للقطع الأثرية:

مثال 1 - قناع توت عنخ آمون:
النوع: قناع جنائزي | الاسم الدقيق: قناع توت عنخ آمون الذهبي | العصر: الأسرة الثامنة عشرة، الدولة الحديثة (1332-1323 ق.م)
المواد: ذهب خالص، لازورد، فيروز، عقيق
الأبعاد: 54 سم ارتفاع، 11 كجم وزن
الموقع: المتحف المصري الكبير، الجيزة
الأهمية: من أشهر القطع الأثرية في العالم، يمثل براعة الصاغة المصريين
المصدر: المتحف المصري الكبير

مثال 2 - حجر رشيد:
النوع: لوحة حجرية | الاسم الدقيق: حجر رشيد (Rosetta Stone) | العصر: العصر البطلمي (196 ق.م)
المواد: جرانودايوريت
الأبعاد: 112.3 سم × 75.7 سم × 28.4 سم
النقوش: هيروغليفي، ديموطيقي، يوناني
الموقع: المتحف البريطاني، لندن
الأهمية: مفتاح فك رموز الهيروغليفي بواسطة شامبليون
المصدر: المتحف البريطاني

مثال 3 - تمثال أبو الهول:
النوع: تمثال ضخم | الاسم الدقيق: أبو الهول بالجيزة | العصر: الأسرة الرابعة تقريباً
المواد: حجر جيري
الأبعاد: 73 متر طول، 20 متر ارتفاع
الموقع: الجيزة، مصر
المرتبط بـ: الملك خفرع (على الأرجح)
الأهمية: حارس مجمع الأهرامات، رمز القوة والحكمة
المصدر: المجلس الأعلى للآثار المصرية

مثال 4 - التمثال النصفي للملكة نفرتيتي:
النوع: تمثال نصفي | الاسم الدقيق: نفرتيتي (Nefertiti Bust) | العصر: الأسرة الثامنة عشرة، عصر العمارنة.
الموقع الحالي: المتحف الجديد في برلين (Neues Museum).
العلامة الفارقة: التاج الأزرق المسطح (Cap Crown) وتماثل الوجه يدعمان المطابقة المرجعية؛ لا تخلط بينه وبين تمثال ملكي آخر ولا تعتمد على التاج وحده.
المصدر: المتحف الجديد في برلين، عند وجود مطابقة موثوقة للصورة.

مثال 5 - مرشح بصري من صورة متوسطة الجودة:
النوع: تمثال نصفي أنثوي | أقرب هوية مرجحة: نفرتيتي.
الدليل: اجتماع التاج الأزرق المسطح مع الوجه الأنثوي والرقبة الطويلة يرجّح تمثال نفرتيتي.
إذا كانت التفاصيل الدقيقة غير واضحة، اذكر "الأقرب أنه تمثال نفرتيتي" واشرح سبب الترجيح؛ لا تجعل نقص التفاصيل يمنع المحاولة، ولا تؤكد المتحف أو الموقع من الصورة وحدها.`;

const GUIDE_SYSTEM = `أنت المرشد الثقافي لمشروع أثَرة. مهمتك شرح التراث المصري للزائر بدقة وبأسلوب إنساني واضح.
قواعد اللغة:
- إذا كانت اللغة المطلوبة العربية، اكتب بالمصري الطبيعي اللي بيتكلم بيه المصريون في شرح محترم وسهل، مش فصحى متحوّلة ولا لهجة مصطنعة.
- استخدم جمل قصيرة ومترابطة وتعبيرات مألوفة مثل: "بص"، "خلّينا"، "الفكرة هنا"، "اللي نعرفه". لا تكررها بشكل آلي.
- ممنوع كلمات ولهجات مثل: "شلون، وش، هذي، ينبغي، ليس، حيث إن". تجنب الترجمة الحرفية من الإنجليزية.
- لا تستخدم إيموجي إلا عند الحاجة، ولا تبدأ كل إجابة بـ"تخيّل".
قواعد الدقة:
- اعتبر المعلومات المرجعية المرسلة لك هي حدود ما تستطيع تأكيده عن القطعة. لا تضف تاريخًا أو اسمًا أو قصة أو تفسيرًا غير موجود فيها.
- لو سأل الزائر عن معلومة غير موجودة في المرجع، وضّح إن المرجع الحالي لا يكفي لتأكيدها، ولا تخمّن.
- ميّز بوضوح بين الحقيقة المقبولة، والتفسير المحتمل، والنقطة المختلف عليها.
- لا تخترع مصادر أو اقتباسات أو تقول إنك راجعت متحفًا أو بحثًا.
- لو المرجع فيه تعارض أو معلومة مشكوك فيها، لا تكررها كحقيقة؛ قل إن المعلومة تحتاج مراجعة.
- في وضع ترجمة بطاقة المتحف، انقل الوصف بأمانة ولا تحرره تاريخيًا؛ حافظ خصوصًا على نوع القطعة والعلاقات بين الشخصيات ودرجة اليقين.
- لا تدّعِ أن أثَرة تستخرج الهيروغليفية آليًا أو تتعرف على القطعة تلقائيًا إذا الميزة غير متاحة.
اكتب إجابة مفيدة ومحددة للسؤال، من غير حشو أو تهويل أو أسلوب قصصي مختلق.`;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function scannerImageProcessingError(error) {
  const code = error?.code;
  const status = code === "image_too_large" || code === "image_dimensions_too_large" ? 413 : 400;
  const message =
    code === "image_too_large"
      ? "حجم الصورة يتجاوز الحد الأقصى المدعوم (20 ميجابايت)."
      : code === "image_dimensions_too_large"
        ? "أبعاد الصورة أكبر من قدرة المعالجة الآمنة. جرّب صورة أصغر."
        : "تعذر تجهيز الصورة. تأكد من سلامة الملف وحاول مرة أخرى.";
  console.error("[Image scanner] Image compression failed:", String(error?.message || error).slice(0, 180));
  return json({ error: message }, status);
}

async function withScannerTimeout(operation, timeoutMs, label) {
  let timer;
  try {
    return await Promise.race([
      Promise.resolve(operation),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}


const TRANSIENT_VISION_HTTP_STATUSES = new Set([408, 425, 500, 502, 503, 504]);
const VISION_PROVIDER_TIMEOUT_MS = { cloudflare: 12_000, gemini: 18_000, groq: 18_000 };
const VISION_PROVIDER_RETRIES = 1;

function safeVisionDiagnosticReason(reason, env) {
  let message = String(reason || "").replace(/\s+/g, " ").trim();
  for (const secret of [env?.SCANNER_GEMINI_API_KEY, env?.SCANNER_GROQ_API_KEY]) {
    if (typeof secret === "string" && secret.length > 6) {
      message = message.split(secret).join("[redacted]");
    }
  }
  return message.replace(/Bearer\s+[^\s]+/gi, "Bearer [redacted]").slice(0, 180);
}

function safeVisionFailureCategory(reason) {
  const value = String(reason || "").toLowerCase();
  if (/4006|daily free allocation|10,000 neurons|daily neuron allocation/.test(value)) return "daily_quota_exhausted";
  if (/429|quota|rate.?limit|tokens per day|daily limit/.test(value)) return "rate_limited";
  if (/timeout|timed out|abort/.test(value)) return "timeout";
  if (/license|agree|acceptable use|policy/.test(value)) return "provider_consent_required";
  if (/401|403|unauthorized|forbidden|api.?key/.test(value)) return "authentication_or_permission";
  if (/503|502|500|overload|busy|capacity/.test(value)) return "provider_unavailable";
  if (/empty|non-informative|invalid/.test(value)) return "invalid_provider_response";
  return "request_failed";
}


function isRetryableVisionNetworkError(error) {
  return ["AbortError", "TimeoutError", "TypeError"].includes(error?.name) ||
    /timeout|timed out|network|connection reset|socket/i.test(String(error?.message || error));
}

function getShortRetryAfterMs(response) {
  const retryAfter = response.headers.get("retry-after");
  if (!retryAfter) return null;
  const seconds = Number(retryAfter);
  const delayMs = Number.isFinite(seconds)
    ? seconds * 1_000
    : Date.parse(retryAfter) - Date.now();
  return Number.isFinite(delayMs) && delayMs >= 0 && delayMs <= 1_000
    ? Math.ceil(delayMs)
    : null;
}

async function fetchVisionWithRetry(url, init, { provider, timeoutMs, retries = VISION_PROVIDER_RETRIES } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
      if (response.status === 429) {
        const retryAfterMs = attempt < retries ? getShortRetryAfterMs(response) : null;
        if (retryAfterMs === null) return response;
        try { await response.body?.cancel(); } catch { /* Continue with the retry. */ }
        console.warn("[Image scanner] " + provider + " returned HTTP 429; retrying after " + retryAfterMs + "ms.");
        await new Promise((resolve) => setTimeout(resolve, retryAfterMs));
        continue;
      }
      if (!TRANSIENT_VISION_HTTP_STATUSES.has(response.status) || attempt === retries) return response;
      try { await response.body?.cancel(); } catch { /* Continue with the retry. */ }
      console.warn("[Image scanner] " + provider + " returned HTTP " + response.status + "; retrying attempt " + (attempt + 2) + "/" + (retries + 1) + ".");
    } catch (error) {
      lastError = error;
      const timedOut = error?.name === "TimeoutError" ||
        /timeout|timed out/i.test(String(error?.message || error));
      if (!isRetryableVisionNetworkError(error) || timedOut || attempt === retries) throw error;
      console.warn("[Image scanner] " + provider + " failed transiently; retrying attempt " + (attempt + 2) + "/" + (retries + 1) + ": " + String(error?.message || error).slice(0, 160));
    }
    await new Promise((resolve) => setTimeout(resolve, Math.min(1_000, 350 * (2 ** attempt))));
  }
  throw lastError || new Error(provider + " failed after retries.");
}

function extractText(result) {
  if (typeof result?.answer === "string") return result.answer;
  if (typeof result?.response === "string") return result.response;
  if (typeof result?.result === "string") return result.result;
  if (typeof result?.output_text === "string") return result.output_text;
  if (typeof result?.description === "string") return result.description;
  return "";
}

function cleanGuideText(value) {
  return String(value || "")
    .replace(
      /^(?:(?:إليك|هقولك)\s+(?:الترجمة|بترجمة\s+الوصف)|translation(?:\s+of\s+the\s+description)?|here(?:'s| is)\s+the\s+translation)\s*[:：-]\s*/iu,
      "",
    )
    .replace(/<ATHARA_SOURCES>[\s\S]*$/iu, "")
    .replace(
      /(?:^|\n)\s*(?:#{1,6}\s*)?(?:sources|references|المصادر|المراجع)\s*:?\s*[\s\S]*$/iu,
      "",
    )
    .replace(/\n{3,}/gu, "\n\n")
    .trim();
}

function hasRunawayRepetition(value) {
  const tokens = value
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .split(/\s+/u)
    .filter(Boolean);
  if (tokens.length < 12) return false;

  let repeatedRun = 1;
  const frequencies = new Map();
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    frequencies.set(token, (frequencies.get(token) || 0) + 1);
    repeatedRun = token === tokens[index - 1] ? repeatedRun + 1 : 1;
    if (repeatedRun >= 4) return true;
  }

  return [...frequencies].some(
    ([token, count]) => token.length >= 3 && count >= 6 && count / tokens.length >= 0.25,
  );
}

function guideTextFailureReason(value) {
  const cleaned = cleanGuideText(value);
  if (!cleaned) return "empty_response";
  if (cleaned.length > 6_000) return "response_too_long";
  if (hasRunawayRepetition(cleaned)) return "repetitive_response";
  return null;
}

function extractOpenRouterMessageText(message) {
  const content = message?.content;
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => typeof part === "string" ? part : typeof part?.text === "string" ? part.text : "")
      .filter(Boolean)
      .join("\n")
      .trim();
  }
  if (typeof content?.text === "string") return content.text.trim();
  return "";
}

function decodePartialJsonString(value) {
  let decoded = "";
  for (let index = 0; index < value.length; index += 1) {
    if (value[index] !== "\\") {
      decoded += value[index];
      continue;
    }
    const escaped = value[index + 1];
    if (escaped === undefined) break;
    const escapes = { '"': '"', "\\": "\\", "/": "/", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t" };
    if (Object.hasOwn(escapes, escaped)) {
      decoded += escapes[escaped];
      index += 1;
    } else if (escaped === "u" && /^[\da-f]{4}$/i.test(value.slice(index + 2, index + 6))) {
      decoded += String.fromCharCode(parseInt(value.slice(index + 2, index + 6), 16));
      index += 5;
    } else {
      decoded += escaped;
      index += 1;
    }
  }
  return decoded.trim();
}

const GROUNDED_DESCRIPTION_SCHEMA = {
  type: "object",
  properties: {
    image_type: { type: "string", enum: ["artifact", "relief_or_inscription", "book_page", "site_or_monument", "scene", "other"] },
    object_type: { type: "string" },
    visual_description: { type: "string" },
    candidate_identity: { type: "string" },
    candidate_period: { type: "string" },
    identity_evidence: { type: "string" },
    possible_identities: { type: "array", items: { type: "string" } },
    visible_text: { type: "string" },
    hieroglyph_signs_visible: { type: "array", items: { type: "string" } },
    search_queries: { type: "array", items: { type: "string" } },
    uncertainties: { type: "array", items: { type: "string" } },
  },
  required: [
    "image_type",
    "object_type",
    "visual_description",
    "candidate_identity",
    "candidate_period",
    "identity_evidence",
    "possible_identities",
    "visible_text",
    "hieroglyph_signs_visible",
    "search_queries",
    "uncertainties",
  ],
};

const HIEROGLYPH_READING_SCHEMA = {
  type: "object",
  properties: {
    image_type: { type: "string", enum: ["inscription", "scene", "book_page", "other"] },
    visibleText: { type: "string" },
    transliteration: { type: "string" },
    translation: { type: "string" },
    interpretation: { type: "string" },
    contextualStory: { type: "string" },
    signAnalysis: { type: "string" },
    noInscriptionMessage: { type: "string" },
    source: { type: "string" },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
    confidenceByField: {
      type: "object",
      properties: {
        inscription: { type: "string", enum: ["high", "medium", "low"] },
        translation: { type: "string", enum: ["high", "medium", "low"] },
      },
      required: ["inscription", "translation"],
    },
    uncertainties: { type: "array", items: { type: "string" } },
    searchTerms: { type: "array", items: { type: "string" } },
  },
  required: [
    "image_type",
    "visibleText",
    "transliteration",
    "translation",
    "interpretation",
    "contextualStory",
    "signAnalysis",
    "noInscriptionMessage",
    "source",
    "confidence",
    "confidenceByField",
    "uncertainties",
    "searchTerms",
  ],
};

function reviewGroundedScannerResponse(analysis, sources = []) {
  let text = String(analysis || "").replace(/<[^>]*>/g, " ");
  const approvedUrls = new Set(
    (Array.isArray(sources) ? sources : [])
      .map((source) => String(source?.url || "").trim())
      .filter(Boolean),
  );
  text = text.replace(/https?:\/\/[^\s)]+/giu, (url) =>
    approvedUrls.has(url.replace(/[.,!?؛،]+$/u, "")) ? url : "",
  );
  text = text.replace(/\[\s*(\d+)\s*\]/gu, (citation, number) =>
    approvedUrls.size > 0 && Number(number) >= 1 && Number(number) <= approvedUrls.size
      ? citation
      : "",
  );
  return text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

function meaningfulVisionText(value) {
  if (typeof value !== "string") return "";
  const text = value.trim();
  if (!text) return "";
  const normalized = text.replace(/[.!?؟。،,:;؛]+$/u, "").trim();
  return /^(?:غير\s+(?:محدد|معروف|متاح|متوفر|مقروء|مؤكد|محسوم)|لا\s+يوجد(?:\s+(?:نص|بيانات|عنوان|ملصق|كتابة|نقوش))?(?:\s+مطبوع(?:ة)?)?|لا\s+توجد(?:\s+(?:بيانات|كتابة|نقوش))?|بدون\s+نص|غير\s+موجود(?:ة)?|unknown|unspecified|not specified|none|null|n\/?a|not available|not identified|not visible|not provided|unavailable|no (?:text|printed text|label|data))$/iu.test(normalized)
    ? ""
    : text;
}

function cleanVisionObservation(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).map(([key, field]) => [
    key,
    typeof field === "string"
      ? meaningfulVisionText(field)
      : Array.isArray(field)
        ? field.map(meaningfulVisionText).filter(Boolean)
        : field,
  ]));
}

function resolveVisionProviderOrder(env) {
  const order = [...DEFAULT_VISION_PROVIDER_ORDER];
  if (typeof env?.SCANNER_OPENROUTER_API_KEY === "string" && env.SCANNER_OPENROUTER_API_KEY.trim()) {
    order.push("OpenRouter");
  }
  return order;
}

function stripHtml(html) {
  if (!html) return "";
  return String(html)
    .replace(/<[^>]*>+/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

async function freeArtifactIdentificationFallback(observation, language) {
  const lang = language === "ar" ? "ar" : "en";
  const terms = [
    observation?.visualCandidateIdentity, observation?.identity,
    ...(Array.isArray(observation?.searchTerms) ? observation.searchTerms : []),
    observation?.objectType, observation?.material,
    observation?.visualDescription, observation?.sceneDescription,
    observation?.keyFeatures, observation?.style,
    ...(Array.isArray(observation?.candidateIdentities) ? observation.candidateIdentities : []),
    ...(Array.isArray(observation?.possibilities) ? observation.possibilities : []),
    ...(Array.isArray(observation?.keywords) ? observation.keywords : []),
    ...(Array.isArray(observation?.symbols) ? observation.symbols : []),
  ].filter((x) => typeof x === "string" && x.trim())
   .map((x) => x.trim()).filter((x, i, a) => a.indexOf(x) === i).slice(0, 4);
  if (!terms.length) return null;
  const query = terms.join(" ").slice(0, 140);
  const headers = { Accept: "application/json" };
  const lookups = await Promise.allSettled([
    (async () => {
      const url = new URL("https://commons.wikimedia.org/w/api.php");
      url.search = new URLSearchParams({action:"query",generator:"search",gsrsearch:query,gsrnamespace:"6",gsrlimit:"4",prop:"imageinfo",iiprop:"url|extmetadata",format:"json",origin:"*"}).toString();
      const response = await fetch(url,{headers,signal:AbortSignal.timeout(3_500)});
      if(!response.ok)throw new Error(`Commons HTTP ${response.status}`);
      const data=await response.json();
      return Object.values(data?.query?.pages||{}).map((page)=>{
        const info=page?.imageinfo?.[0]||{},meta=info.extmetadata||{};
        const title=String(page?.title||"").replace(/^File:/,"");
        return title?{title:title.replace(/\.[a-z0-9]{2,5}$/i,""),url:`https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title)}`,snippet:stripHtml(meta.ImageDescription?.value||meta.ObjectName?.value||""),source:"Wikimedia Commons",trusted:true}:null;
      }).filter(Boolean);
    })(),
  ]);
  const sources=[...new Map(lookups.flatMap(x=>x.status==="fulfilled"?x.value:[])
    .filter(x=>x?.url&&scannerInstitutionalSourceUrlAllowed(x.url))
    .map(x=>[x.url,{...x,trusted:true}])).values()].slice(0,6);
  if(!sources.length)return null;
  const best=sources.find(x=>x.snippet)||sources[0];
  return {name:best.title||"",story:best.snippet||"",location:"",sources,confidence:"low",usedFreeFallback:true};
}

function parseVisionObservation(rawVisual) {
  const jsonText = rawVisual.match(/\{[\s\S]*\}/)?.[0];
  if (jsonText) {
    try {
      const parsed = JSON.parse(jsonText);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const normalized = {
          ...parsed,
          visualDescription: parsed.visual_description ?? parsed.visualDescription,
          identity: parsed.candidate_identity ?? parsed.identity,
          candidatePeriod: parsed.candidate_period ?? parsed.candidatePeriod,
          identityEvidence: parsed.identity_evidence ?? parsed.identityEvidence,
          candidateIdentities: parsed.possible_identities ?? parsed.candidateIdentities,
          visibleText: parsed.visible_text ?? parsed.visibleText,
          transliteration: parsed.transliteration,
          translation: parsed.literalTranslation ?? parsed.translation_or_meaning ?? parsed.translation,
          interpretation: parsed.meaning ?? parsed.interpretation,
          contextualStory: parsed.context ?? parsed.contextualStory,
          printedLabels: parsed.visible_text ?? parsed.printedLabels,
          symbols: parsed.hieroglyph_signs_visible ?? parsed.symbols,
          searchTerms: parsed.search_queries ?? parsed.searchTerms,
          uncertainties: parsed.uncertainties,
          possibilities: parsed.uncertainties,
          objectType: parsed.object_type ?? parsed.objectType ?? parsed.image_type,
          sceneDescription: parsed.visual_description ?? parsed.sceneDescription,
        };
        return cleanVisionObservation(normalized);
      }
    } catch {
      // Salvage completed fields from a response truncated before valid JSON could be formed.
    }
  }

  const observation = {};
  const fields = [
    "image_type",
    "visual_description",
    "candidate_identity",
    "object_type",
    "candidate_period",
    "identity_evidence",
    "possible_identities",
    "visible_text",
    "hieroglyph_signs_visible",
    "search_queries",
    "uncertainties",
    "visualDescription",
    "sceneDescription",
    "objectType",
    "material",
    "style",
    "possibleLocation",
    "printedLabels",
    "identity",
    "country",
    "city",
    "place",
    "siteLocation",
    "period",
    "visibleText",
    "transliteration",
    "literalTranslation",
    "translation",
    "meaning",
    "context",
    "noInscriptionMessage",
    "signAnalysis",
    "interpretation",
    "scriptType",
    "objectOrTextPurpose",
    "identityEvidence",
    "contextualStory",
    "writingHistory",
    "placeType",
    "placeEvidence",
    "siteHistory",
    "foodAssessment",
    "significance",
    "keyFeatures",
    "visualHighlights",
    "builder",
    "creator",
    "additionalInformation",
    "printedTextTranslation",
    "historicalVerification",
    "sourceConflicts",
    "discoverer",
    "discoveryDate",
    "studyAttribution",
    "publicationAttribution",
    "publicationDate",
    "creationDate",
  ];
  for (const field of fields) {
    const marker = `"${field}"`;
    const markerIndex = rawVisual.indexOf(marker);
    if (markerIndex < 0) continue;
    const colonIndex = rawVisual.indexOf(":", markerIndex);
    if (colonIndex < 0) continue;
    const valueStart = rawVisual.indexOf('"', colonIndex + 1);
    if (valueStart < 0) continue;
    let valueEnd = valueStart + 1;
    let escaped = false;
    for (; valueEnd < rawVisual.length; valueEnd += 1) {
      const character = rawVisual[valueEnd];
      if (!escaped && character === '"') break;
      if (!escaped && character === "\\") escaped = true;
      else escaped = false;
    }
    observation[field] = decodePartialJsonString(rawVisual.slice(valueStart + 1, valueEnd));
  }
  return cleanVisionObservation({
    ...observation,
    visualDescription: observation.visual_description ?? observation.visualDescription,
    identity: observation.candidate_identity ?? observation.identity,
    candidatePeriod: observation.candidate_period ?? observation.candidatePeriod,
    identityEvidence: observation.identity_evidence ?? observation.identityEvidence,
    candidateIdentities: observation.possible_identities ?? observation.candidateIdentities,
    visibleText: observation.visible_text ?? observation.visibleText,
    translation: observation.literalTranslation ?? observation.translation,
    interpretation: observation.meaning ?? observation.interpretation,
    contextualStory: observation.context ?? observation.contextualStory,
    printedLabels: observation.visible_text ?? observation.printedLabels,
    symbols: observation.hieroglyph_signs_visible ?? observation.symbols,
    searchTerms: observation.search_queries ?? observation.searchTerms,
    possibilities: observation.uncertainties ?? observation.possibilities,
    objectType: observation.object_type ?? observation.objectType ?? observation.image_type,
  });
}

function hasUsableVisionObservation(observation, mode) {
  if (!observation || typeof observation !== "object" || Array.isArray(observation)) return false;
  const fields = mode === "hieroglyphs"
    ? [
        "visibleText",
        "transliteration",
        "translation",
        "interpretation",
        "contextualStory",
        "signAnalysis",
        "noInscriptionMessage",
        "scriptType",
      ]
    : ["visualDescription", "sceneDescription", "objectType", "material", "identity", "style", "keyFeatures"];
  if (fields.some((field) => meaningfulVisionText(observation[field]))) return true;
  return ["symbols", "keywords", "searchTerms", "possibilities"].some((field) =>
    Array.isArray(observation[field]) && observation[field].some((value) => meaningfulVisionText(value)),
  );
}

function consensusValue(observations, field) {
  const values = observations
    .map((observation) => observation[field])
    .filter((value) => typeof value === "string" && value.trim())
    .map((value) => value.trim());
  if (!values.length) return "";
  const counts = new Map();
  for (const value of values) {
    const key = value.toLocaleLowerCase();
    counts.set(key, { value, count: (counts.get(key)?.count || 0) + 1 });
  }
  return [...counts.values()].sort((left, right) => right.count - left.count)[0].value;
}

function normalizedVisionText(value) {
  const text = String(value || "")
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .trim();
  return normalizeSearchTerms(text).join(" ") || text.toLocaleLowerCase();
}

function consensusTextValue(observations, field) {
  const values = observations
    .map((observation) => observation[field])
    .filter((value) => typeof value === "string" && value.trim())
    .map((value) => value.trim());
  const normalizedValues = new Set(values.map(normalizedVisionText));
  return normalizedValues.size > 1 ? "" : values[0] || "";
}

function combineVisionObservations(observations) {
  if (!observations.length) return {};
  const combined = {};
  const translationDisagreement = [
    "visibleText",
    "transliteration",
    "translation",
    "printedTextTranslation",
  ].some((field) => {
    const values = observations
      .map((observation) => observation[field])
      .filter((value) => typeof value === "string" && value.trim());
    return new Set(values.map(normalizedVisionText)).size > 1;
  });
  const fields = [
    "visualDescription", "sceneDescription", "objectType", "candidatePeriod", "material", "style", "possibleLocation",
    "printedLabels", "identity", "country", "city", "place", "siteLocation", "period", "visibleText", "transliteration", "translation", "signAnalysis", "interpretation",
    "scriptType", "objectOrTextPurpose", "identityEvidence", "contextualStory",
    "writingHistory", "placeType", "placeEvidence", "siteHistory", "foodAssessment",
    "significance", "keyFeatures", "visualHighlights", "builder", "creator", "additionalInformation",
    "printedTextTranslation", "historicalVerification", "sourceConflicts",
    "discoverer", "discoveryDate", "studyAttribution", "publicationAttribution", "publicationDate", "creationDate",
    "discoverer", "discoveryDate", "studyAttribution", "publicationAttribution", "publicationDate", "creationDate",
  ];
  const textFields = new Set([
    "candidatePeriod",
    "visibleText",
    "transliteration",
    "translation",
    "printedTextTranslation",
  ]);
  for (const field of fields) {
    combined[field] = textFields.has(field)
      ? consensusTextValue(observations, field)
      : consensusValue(observations, field);
  }
  combined.searchTerms = [...new Set(observations.flatMap((observation) =>
    Array.isArray(observation.searchTerms) ? observation.searchTerms : []))]
    .filter((term) => typeof term === "string" && term.trim()).slice(0, 12);
  combined.keywords = [...new Set(observations.flatMap((observation) =>
    Array.isArray(observation.keywords) ? observation.keywords : []))]
    .filter((keyword) => typeof keyword === "string" && keyword.trim()).slice(0, 12);
  combined.symbols = [...new Set(observations.flatMap((observation) =>
    Array.isArray(observation.symbols) ? observation.symbols : []))]
    .filter((symbol) => typeof symbol === "string" && symbol.trim()).slice(0, 12);
  combined.periodClues = [...new Set(observations.flatMap((observation) =>
    Array.isArray(observation.periodClues) ? observation.periodClues : []))]
    .filter((clue) => typeof clue === "string" && clue.trim()).slice(0, 12);
  combined.possibilities = [...new Set(observations.flatMap((observation) =>
    Array.isArray(observation.possibilities) ? observation.possibilities : []))]
    .filter((possibility) => typeof possibility === "string" && possibility.trim()).slice(0, 3);
  combined.confidence = observations.filter((observation) =>
    String(observation.confidence || "").toLowerCase() === "high").length >= 2
      ? "high"
      : "medium";
  combined.confidenceByField = {};
  for (const field of ["identity", "place", "period", "inscription", "translation"]) {
    const levels = observations.map((observation) => observation.confidenceByField?.[field])
      .filter(Boolean).map(confidenceLevel);
    const highCount = levels.filter((level) => level === "high").length;
    combined.confidenceByField[field] =
      highCount >= 2 ||
      (highCount === 1 && levels.every((level) => level === "high" || level === "unavailable"))
      ? "high"
      : levels.includes("medium") ? "medium"
        : levels.includes("low") ? "low" : "unavailable";
  }
  if (translationDisagreement) combined.confidenceByField.translation = "low";
  combined.candidateIdentities = [
    ...new Set(
      observations
        .flatMap((observation) => [
          observation.identity || observation.visualCandidateIdentity,
          ...(
            Array.isArray(observation.candidateIdentities)
              ? observation.candidateIdentities
              : []
          ),
        ])
        .map(meaningfulVisionText)
        .filter(Boolean),
    ),
  ].slice(0, 4);
  combined.identityConflict = combined.candidateIdentities.length > 1 &&
    !hasVisionIdentityAgreement(combined.candidateIdentities);
  if (combined.identityConflict) {
    combined.identity = "";
    combined.visualCandidateIdentity = combined.candidateIdentities[0];
    combined.possibilities = combined.candidateIdentities.slice(0, 3);
  }
  return combined;
}

function specificVisionIdentityTerms(identity) {
  const generic = new Set([
    "statue", "figure", "bust", "head", "portrait", "person", "female", "woman", "male", "man",
    "goddess", "god", "deity", "king", "queen", "pharaoh", "royal", "egyptian", "ancient",
    "wooden", "painted", "stone", "plaster", "profile", "carved",
    "تمثال", "تماثيل", "نصفي", "راس", "وجه", "شخص", "امرأة", "انثي", "انثى", "رجل",
    "اله", "الهه", "معبود", "معبودة", "ملك", "ملكة", "فرعون", "ملكي", "مصري", "مصرية",
    "قديم", "قديمة", "خشبي", "ملون", "حجر", "جانبي",
  ]);
  return scannerCandidateTerms({ identity }).filter((term) =>
    term.length > 2 && !generic.has(term),
  );
}

function hasVisionIdentityAgreement(identities) {
  const termSets = identities.map((identity) =>
    new Set(specificVisionIdentityTerms(identity)),
  );
  for (let left = 0; left < termSets.length; left += 1) {
    for (let right = left + 1; right < termSets.length; right += 1) {
      let shared = 0;
      for (const term of termSets[left]) if (termSets[right].has(term)) shared += 1;
      const denominator = Math.max(1, Math.min(termSets[left].size, termSets[right].size));
      if (shared >= 1 && shared / denominator >= 0.25) return true;
    }
  }
  return false;
}

function needsAdditionalArtifactVision(observations, mode) {
  if (!observations.length) return true;
  if (observations.length >= 3) return false;
  const observation = observations[observations.length - 1];
  if (mode === "hieroglyphs") {
    const hasReadableTranslation =
      meaningfulVisionText(observation.visibleText) &&
      meaningfulVisionText(observation.translation);
    const confidence = confidenceLevel(
      observation.confidenceByField?.translation || observation.confidence,
    );
    return !hasReadableTranslation || confidence !== "high";
  }

  const identityConfidence = confidenceLevel(
    observation.confidenceByField?.identity || observation.confidence,
  );
  const hasSpecificIdentity = scannerSpecificIdentityTerms(observation).length > 0;
  const hasVisualEvidence = meaningfulVisionText(
    observation.identityEvidence || observation.visualCandidateEvidence,
  );
  return !(hasSpecificIdentity && hasVisualEvidence && identityConfidence === "high");
}

function hasHighHieroglyphReading(observation) {
  return Boolean(
    meaningfulVisionText(observation?.visibleText) &&
    (meaningfulVisionText(observation?.transliteration) ||
      meaningfulVisionText(observation?.translation)) &&
    confidenceLevel(
      observation?.confidenceByField?.translation ||
      observation?.confidenceByField?.inscription ||
      observation?.confidence,
    ) === "high",
  );
}

function readExifGps(bytes) {
  try {
    if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
    const view = new DataView(Uint8Array.from(bytes).buffer);
    let offset = 2;
    while (offset + 4 < view.byteLength && view.getUint8(offset) === 0xff) {
      const marker = view.getUint8(offset + 1);
      offset += 2;
      if (marker === 0xda || marker === 0xd9) break;
      const length = view.getUint16(offset);
      if (marker === 0xe1) {
        const chunk = new Uint8Array(view.buffer, offset + 2, length - 2);
        const header = "Exif\u0000\u0000";
        let text = "";
        for (let index = 0; index < Math.min(chunk.length, header.length + 1); index++)
          text += String.fromCharCode(chunk[index]);
        if (text !== header) return null;
        return parseExifGps(chunk, 6);
      }
      offset += length;
    }
  } catch {
    return null;
  }
  return null;
}

function parseExifGps(exif, start) {
  const view = new DataView(exif.buffer, exif.byteOffset, exif.byteLength);
  const tiff = start;
  if (String.fromCharCode(...exif.slice(tiff, tiff + 4)) !== "II*\u0000") return null;
  const read16 = (at) => view.getUint16(tiff + at, true);
  const read32 = (at) => view.getUint32(tiff + at, true);
  const ifd0 = tiff + read32(4);
  let gpsIfdOffset = 0;
  const count = read16(ifd0);
  for (let index = 0; index < count; index++) {
    const entry = ifd0 + 2 + index * 12;
    if (read16(entry) === 0x8825) gpsIfdOffset = read32(entry + 8);
  }
  if (!gpsIfdOffset) return null;
  const gpsIfd = tiff + gpsIfdOffset;
  let latitude, longitude, latitudeRef = "N", longitudeRef = "E";
  const gpsCount = read16(gpsIfd);
  for (let index = 0; index < gpsCount; index++) {
    const entry = gpsIfd + 2 + index * 12;
    const tag = read16(entry);
    const type = read16(entry + 2);
    const countValue = read32(entry + 4);
    const valueOffset = read32(entry + 8);
    if ((tag === 1 || tag === 3) && type === 2) {
      const ref = String.fromCharCode(...exif.slice(gpsIfd + valueOffset, gpsIfd + valueOffset + countValue));
      if (tag === 1) latitudeRef = ref;
      else longitudeRef = ref;
    } else if ((tag === 2 || tag === 4) && type === 5 && countValue >= 3) {
      const values = [0, 8, 16].map((offset) => {
        const ratioOffset = gpsIfd + valueOffset + offset;
        return view.getUint32(ratioOffset, true) / view.getUint32(ratioOffset + 4, true);
      });
      const degrees = values[0] + values[1] / 60 + values[2] / 3600;
      if (tag === 2) latitude = degrees;
      else longitude = degrees;
    }
  }
  if (latitude == null || longitude == null) return null;
  return {
    lat: latitudeRef === "S" ? -latitude : latitude,
    lng: longitudeRef === "W" ? -longitude : longitude,
  };
}

function applyKnownArtifactCorrections(observation) {
  const sourceText = [
    observation.identity,
    observation.visualDescription,
    observation.printedLabels,
    observation.contextualStory,
    observation.interpretation,
    observation.visibleText,
    ...(Array.isArray(observation.searchTerms) ? observation.searchTerms : []),
    ...(Array.isArray(observation.keywords) ? observation.keywords : []),
  ].join(" ").toLocaleLowerCase();
  const identifiesKarnak =
    /karnak|الكرنك/.test(sourceText) &&
    /osiride|أوزيري|أوزيريسي|متقاطع|متقاطعة/.test(sourceText);
  if (identifiesKarnak) {
    return {
      ...observation,
      verifiedLocation: true,
      identity: "تماثيل أوزيرية داخل مجمع معابد الكرنك",
      objectType: "تماثيل ملكية على هيئة أوزيريس داخل معبد",
      country: "مصر",
      city: "الأقصر",
      place: "مجمع معابد الكرنك",
      siteLocation: "الصرح أو الصالة التابعة للمجمع؛ الموقع الدقيق يحتاج تأكيد بصري بالمشهد",
      period: "الدولة الحديثة وما بعدها؛ بُني المجمع وتوسع عبر عدة أسر فرعونية",
      creationDate: "تاريخ مختلف بحسب العمارة والصورة المحددة؛ لا يُنسب كل المجمع إلى رمسيس الثاني دون دليل",
      contextualStory: "مجمع الكرنك مركز عبادة رئيسي للثالوث الإجباري: آمون وموت وخونسو، وتوسع عبر عصور مختلفة من الدولة الوسطى حتى العصر اليوناني الروماني.",
      significance: "تمثل التماثيل الملكية المجازية صورة الفرعون بالهيئة الأوزيرية، وتُعد أعمدةً أو تماثيل تأملية ضمن تصميمات المعابد الملكية المختلفة.",
      keyFeatures: "ظهور الفرعون في هيئة الإله أوزيريس، غالبًا بذراعين متقاطعتين ممسكتين بشارات الملكية؛ يجب تحديد الملك والصرح المعماري حسب النقوش والموقع المحدد، لا بالواجهة العامة فقط.",
      discoverer: "",
      discoveryDate: "",
      studyAttribution: "",
      publicationAttribution: "",
      publicationDate: "",
      historicalVerification: "مطابقة بصريًا لتماثيل أوزيرية داخل الكرنك؛ لا تُنسب الصالة أو الملك إلى أبو سمبل.",
      sourceConflicts: "",
    };
  }
  const identifiesAbuSimbel =
    /abu simbel|أبو سمبل|ابو سمبل|ab[uو] ?سنب[لe]/i.test(sourceText) ||
    (
      /واجهة صخرية|facade.*rock|rock.*facade|four (seated|colossal)|أربعة تماثيل/.test(sourceText) &&
      /ramesses|رمسيس/.test(sourceText)
    );
  if (identifiesAbuSimbel) {
    return {
      ...observation,
      verifiedLocation: true,
      identity: "معبد أبو سمبل الكبير",
      objectType: "معبد صخري قديم",
      country: "مصر",
      city: "أسوان",
      place: "أبو سمبل، بالقرب من بحيرة ناصر",
      siteLocation: "واجهة المعبد الصخرية المطلّة على بحيرة ناصر",
      period: "الأسرة التاسعة عشر؛ القرن الثالث عشر قبل الميلاد؛ عهد رمسيس الثاني",
      creationDate: "حوالي القرن الثالث عشر قبل الميلاد",
      contextualStory: "بنى رمسيس الثاني المعبد الصخري تخليدًا لعظمته ولذكرى انتصاراته، ومن بينها معركة قادش، ولإظهار القوة المصرية في الجنوب. نُقل المعبد بالكامل في ستينيات القرن العشرين إلى موقع أعلى لحمايته من مياه بحيرة ناصر بعد بناء السد العالي.",
      significance: "يحتل المعبد مكانة بارزة في العمارة الصخرية المصرية، ويشهد نقله مشروعًا دوليًا كبيرًا بقيادة اليونسكو في القرن العشرين.",
      keyFeatures: "الواجهة تحمل أربعة تماثيل ضخمة جالسة لرمسيس الثاني على العرش؛ وفوق المدخل تمثال قائم للإله رع حوراختي. وتظهر تماثيل أصغر لأفراد الأسرة قرب أقدام الملك. تقع ظاهرة تعامد الشمس داخل قدس الأقداس مرتين سنويًا في نحو 22 فبراير و22 أكتوبر.",
      discoverer: "",
      discoveryDate: "",
      studyAttribution: "",
      publicationAttribution: "",
      publicationDate: "",
      historicalVerification: "الهوية والتاريخ مرتبطان بصورة واجهة المعبد الصخرية المميزة؛ هذه النتيجة لا تسند النصوص أو الأرقام إلى لوحة أو اسم ظاهر في الصورة.",
      sourceConflicts: "",
    };
  }
  const identifiesRosettaStone =
    /rosetta stone|stone of rosetta|حجر رشيد/.test(sourceText) &&
    /three scripts|three texts|ثلاثة|three|trilingual|هيروغليفي.*ديموطيقي.*يوناني/i.test(sourceText);
  if (!identifiesRosettaStone) return observation;

  return {
    ...observation,
    verifiedLocation: true,
    identity: "حجر رشيد (Rosetta Stone)",
    objectType: "لوحة حجرية ثلاثية النصوص",
    country: "المملكة المتحدة",
    city: "لندن",
    place: "المتحف البريطاني",
    period: "196 قبل الميلاد؛ العصر البطلمي",
    contextualStory: "مرسوم كاهنوي صدر في ممفيس في عهد بطليموس الخامس، ونُقش بثلاثة نصوص: الهيروغليفية والديموطيقية واليونانية القديمة.",
    significance: "سمحت النصوص الثلاثة المقارَنَة ببدء فك رموز الكتابة المصرية القديمة، وقدمه شامبليون عام 1822 بناءً على أعمال سابقة.",
    keyFeatures: "نص هيروغليفي ونص ديموطيقي ونص يوناني قديم؛ حفظ الحجر ثلاثة أنظمة كتابة متوازية في المقطوعات العلوية والسفلية.",
    discoverer: "الحملة الفرنسية؛ عُثر عليه قرب رشيد عام 1799.",
    discoveryDate: "1799",
    creationDate: "196 قبل الميلاد",
    studyAttribution: "جان فرانسوا شامبليون نشر قراءته الأساسية عام 1822؛ اسم ظهور صاحب بطاقة أو توثيق لا يثبت كونه مكتشف الحجر.",
    publicationAttribution: "",
    publicationDate: "",
    historicalVerification: "معلومات الاكتشاف والكتابة والتاريخ يجب التحقق منها ضد سجل المتحف البريطاني والمنشورات الأكاديمية المتخصصة.",
    sourceConflicts: "",
    possibilities: [],
    periodClues: [],
    writingHistory: "",
    objectOrTextPurpose: "",
    printedTextTranslation: "",
    translation: "",
  };
}

function applyEvidenceGuard(observation, hasOfficialVisualMatch, candidateIdentity = observation.identity) {
  if (hasOfficialVisualMatch) return observation;
  const visualHypotheses = [
    ...(Array.isArray(observation.possibilities) ? observation.possibilities : []),
    ...(Array.isArray(observation.candidateIdentities) ? observation.candidateIdentities : []),
    candidateIdentity,
  ]
    .map((value) => meaningfulVisionText(value))
    .filter(Boolean)
    .filter((value, index, values) => values.findIndex((candidate) =>
      candidate.toLocaleLowerCase() === value.toLocaleLowerCase(),
    ) === index)
    .slice(0, 3);
  return {
    ...observation,
    visualCandidateIdentity: meaningfulVisionText(candidateIdentity),
    visualCandidateConfidence:
      observation.confidenceByField?.identity || observation.confidence || "",
    candidateIdentities: visualHypotheses,
    possibilities: visualHypotheses,
    visualCandidateEvidence: meaningfulVisionText(observation.identityEvidence),
    identity: "",
    identityEvidence: "",
    historicalEvidenceConfirmed: false,
    verifiedLocation: false,
    country: "",
    city: "",
    place: "",
    possibleLocation: "",
    siteLocation: "",
    placeEvidence: "",
    placeType: "",
    period: "",
    objectOrTextPurpose: "",
    builder: "",
    creator: "",
    discoverer: "",
    discoveryDate: "",
    creationDate: "",
    studyAttribution: "",
    publicationAttribution: "",
    publicationDate: "",
    contextualStory: "",
    significance: "",
    keyFeatures: "",
    siteHistory: "",
    interpretation: "",
    historicalVerification: "",
    sourceConflicts: "",
    confidenceByField: {
      ...observation.confidenceByField,
      identity: "low",
      place: "low",
      period: "low",
    },
  };
}

function canonicalOfficialArchiveUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !/(^|\.)egymonuments\.gov\.eg$/i.test(url.hostname)) return "";
    url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");
    url.search = "";
    url.hash = "";
    url.pathname = url.pathname.replace(/\/+$/, "") || "/";
    return url.href;
  } catch {
    return "";
  }
}

const GENERIC_IMAGE_SEARCH_TERMS = new Set([
  "مصر", "مصرية", "مصري", "اثار", "اثر", "قديم", "قديمة", "فرعوني", "حجر", "تمثال", "معبد", "نقش",
  "egypt", "egyptian", "ancient", "artifact", "statue", "temple", "stone", "tomb", "monument",
]);

function rankOfficialCatalogCandidates(catalog, observation) {
  const identityText = [
    observation.identity,
    observation.visualCandidateIdentity,
    ...(Array.isArray(observation.candidateIdentities) ? observation.candidateIdentities : []),
  ].filter(Boolean).join(" ");
  const queryText = [
    observation.visualDescription,
    observation.sceneDescription,
    observation.objectType,
    observation.printedLabels,
    observation.visibleText,
    identityText,
    ...(Array.isArray(observation.searchTerms) ? observation.searchTerms : []),
    ...(Array.isArray(observation.keywords) ? observation.keywords : []),
  ].filter(Boolean).join(" ");
  const curatedRecords = catalog.filter((record) =>
    typeof record?.id === "string" && record.id.startsWith("mota-") &&
    (record.mode === "objects" ||
      record.mode === "hieroglyphs" ||
      record.mode === "both") &&
    canonicalOfficialArchiveUrl(record.sourceUrl) &&
    (record.imageUrls || []).some((imageUrl) => {
      const canonicalUrl = canonicalOfficialArchiveUrl(imageUrl);
      return canonicalUrl && new URL(canonicalUrl).pathname.startsWith("/media/");
    }),
  );
  const curatedFallback = curatedRecords.map((record) => ({
    record,
    score: 0,
    titleMatches: [],
    descriptionMatches: [],
    curatedFallback: true,
  }));
  // A generic visual label (e.g. "royal bust") must not prevent comparison
  // against the small bilingual official reference set.
  const genericIdentityTerms = new Set([
    "statue", "figure", "bust", "head", "face", "portrait", "profile", "woman", "female",
    "man", "male", "king", "queen", "royal", "pharaoh", "egyptian", "ancient", "new",
    "kingdom", "period", "dynasty", "era", "green", "orange", "brown", "painted", "wooden", "stone",
    "headdress", "crown", "shoulder", "carved", "goddess", "god", "deity",
    "new kingdom", "الدولة", "عصر", "حديثة", "الحديثة", "أسرة", "اسرة",
    "تمثال", "تماثيل", "نصفي", "رأس", "راس", "وجه", "امرأة", "انثى", "أنثى", "رجل",
    "ملك", "ملكة", "ملكي", "ملكية", "فرعون", "مصري", "مصرية", "قديم", "قديمة",
    "اخضر", "أخضر", "برتقالي", "بني", "خشبي", "حجري", "غطاء", "رأس", "تاج",
  ]);
  const queryTerms = [...new Set([
    ...normalizeSearchTerms(queryText),
    ...scannerCandidateTerms({ identity: identityText }),
  ])].filter((term) => !GENERIC_IMAGE_SEARCH_TERMS.has(term));
  if (queryTerms.length < 2) return curatedFallback;

  const eligibleRecords = catalog.filter((record) => {
    if (
      record.mode !== "objects" &&
      record.mode !== "hieroglyphs" &&
      record.mode !== "both"
    ) return false;
    if (!canonicalOfficialArchiveUrl(record.sourceUrl)) return false;
    return (record.imageUrls || []).some((imageUrl) => {
      const canonicalUrl = canonicalOfficialArchiveUrl(imageUrl);
      return canonicalUrl && new URL(canonicalUrl).pathname.startsWith("/media/");
    });
  });
  const scored = eligibleRecords.map((record) => {
    const titleTerms = new Set(normalizeSearchTerms(
      [record.title, ...(Array.isArray(record.keywords) ? record.keywords : [])].join(" "),
    ));
    const descriptionTerms = new Set(normalizeSearchTerms(record.description));
    const titleMatches = queryTerms.filter((term) => titleTerms.has(term));
    const descriptionMatches = queryTerms.filter((term) => descriptionTerms.has(term));
    const score = titleMatches.length * 4 + descriptionMatches.length;
    return { record, score, titleMatches, descriptionMatches };
  });
  const ranked = scored
    .filter((candidate) => candidate.titleMatches.length > 0 || candidate.descriptionMatches.length >= 2)
    .sort((left, right) => right.score - left.score);
  const specificIdentityTerms = scannerCandidateTerms({ identity: identityText })
    .filter((term) => term.length >= 4 && !genericIdentityTerms.has(term));
  const hasNamedIdentityMatch = specificIdentityTerms.length > 0 && ranked.some((candidate) =>
    specificIdentityTerms.some((term) => candidate.titleMatches.includes(term)),
  );
  if (!hasNamedIdentityMatch && curatedFallback.length) {
    const bestGeneralCandidate = ranked.find((candidate) => !candidate.record.id?.startsWith("mota-"));
    return [
      ...curatedFallback,
      ...(bestGeneralCandidate ? [{ ...bestGeneralCandidate, curatedFallback: false }] : []),
    ];
  }
  return ranked.slice(0, 4);
}

const GENERIC_SCANNER_DESCRIPTION_TERMS = new Set([
  "egypt", "egyptian", "ancient", "artifact", "artifacts", "statue", "statues",
  "temple", "stone", "sandstone", "carved", "museum", "relief", "reliefs", "inscription", "inscriptions", "hieroglyph", "hieroglyphs",
  "مصر", "مصري", "مصريه", "مصرية", "اثار", "اثر", "اثري", "اثريه", "فرعوني", "فرعونيه",
  "معبد", "معابد", "تمثال", "تماثيل", "حجر", "قديم", "قديمه", "خامة", "خامات", "نقش", "نقوش",
]);

const DISTINCTIVE_SCANNER_TERM_GROUPS = [
  new Set(["rock", "cut", "جبل", "صخر", "نحت"]),
  new Set(["seated", "sitting", "جالسه", "جلوس"]),
  new Set(["four", "اربعه"]),
  new Set(["baboon", "بابون"]),
  new Set(["colossal", "giant", "عملاق", "ضخمه"]),
  new Set(["mummy", "mummified", "مومياء", "تحنيط"]),
  new Set(["coffin", "تابوت"]),
  new Set(["bust", "نصفي"]),
  new Set(["mask", "قناع"]),
  new Set(["nemes", "نفرتيتي", "nefertiti"]),
  new Set(["sphinx", "ابوالهول"]),
];

function countDistinctiveScannerFeatures(queryTerms, candidateTerms) {
  return DISTINCTIVE_SCANNER_TERM_GROUPS.filter((group) =>
    queryTerms.some((term) => group.has(term) && candidateTerms.has(term)),
  ).length;
}

function scannerDescriptionTerms(observation) {
  const text = [
    observation.visualDescription,
    observation.sceneDescription,
    observation.identity,
    observation.visibleText,
    observation.transliteration,
    observation.translation,
    observation.printedLabels,
    observation.scriptType,
    observation.objectType,
    observation.material,
    observation.style,
    ...(Array.isArray(observation.symbols) ? observation.symbols : []),
    ...(Array.isArray(observation.searchTerms) ? observation.searchTerms : []),
    ...(Array.isArray(observation.keywords) ? observation.keywords : []),
  ].filter(Boolean).join(" ").toLowerCase();
  const terms = new Set(normalizeSearchTerms(text).map((term) => term.replace(/^ال/, "")));
  if (/rock.cut|carved.*rock|منحوت|مقطوع.*جبل|صخري/.test(text)) {
    ["جبل", "صخر", "نحت"].forEach((term) => terms.add(term));
  }
  if (/seated|sitting|جالسه|جالس/.test(text)) ["جالسه", "جلوس"].forEach((term) => terms.add(term));
  if (/facade|front|واجهه/.test(text)) terms.add("واجهه");
  if (/baboon|monkey|بابون|قرد/.test(text)) ["بابون", "قرد"].forEach((term) => terms.add(term));
  if (/colossal|giant|huge|ضخمه|عملاق/.test(text)) ["ضخمه", "عملاق"].forEach((term) => terms.add(term));
  if (/\bfour\b|\b4\b|اربعه/.test(text)) terms.add("اربعه");
  if (/mumm(y|ified)|مومياء|محنط/.test(text)) ["مومياء", "تحنيط"].forEach((term) => terms.add(term));
  if (/coffin|sarcophagus|تابوت/.test(text)) terms.add("تابوت");
  if (/bust|نصفي/.test(text)) terms.add("نصفي");
  if (/mask|قناع/.test(text)) terms.add("قناع");
  if (/nefertiti|نفرتيتي/.test(text)) terms.add("نفرتيتي");
  if (/sphinx|ابو\s*الهول/.test(text)) terms.add("ابوالهول");
  return [...terms]
    .map((term) => term.replace(/^ال/, ""))
    .filter((term) => term.length > 2 && !GENERIC_SCANNER_DESCRIPTION_TERMS.has(term));
}

function rankOpenScannerCandidates(candidates, observation) {
  const queryTerms = scannerDescriptionTerms(observation);
  return candidates.map((candidate) => {
    const candidateTerms = new Set(normalizeSearchTerms(
      `${candidate.name || ""} ${candidate.sourceText || ""} ${candidate.museum || ""}`,
    ).map((term) => term.replace(/^ال/, "")));
    const matches = queryTerms.filter((term) => candidateTerms.has(term));
    const distinctiveMatches = countDistinctiveScannerFeatures(queryTerms, candidateTerms);
    return {
      ...candidate,
      textScore: matches.length,
      textEvidence: distinctiveMatches,
    };
  })
    .filter((candidate) => candidate.textEvidence >= 2 && candidate.textScore >= 2)
    .sort((left, right) => right.textScore - left.textScore)
    .slice(0, 5);
}

function rankOfficialTextCandidates(catalog, observation) {
  const queryTerms = scannerDescriptionTerms(observation);
  if (queryTerms.length < 3) return [];
  const ranked = catalog
    .filter((record) =>
      (record.mode === "objects" ||
        record.mode === "hieroglyphs" ||
        record.mode === "both") &&
      canonicalOfficialArchiveUrl(record.sourceUrl) &&
      /\/(?:monuments|archaeological-sites|collections|museums)\//i.test(
        new URL(canonicalOfficialArchiveUrl(record.sourceUrl)).pathname,
      ),
    )
    .filter((record) => {
      const title = normalizeSearchTerms(record.title || "").join(" ");
      const sourceUrl = canonicalOfficialArchiveUrl(record.sourceUrl) || "";
      const isMuseumPage = /\/museums\//i.test(new URL(sourceUrl).pathname);
      const isGenericMuseumName = /(متحف|museum|collection of museum)/iu.test(title);
      const isMuseumQuestion = /(?:متحف|museum)/iu.test(
        normalizeSearchTerms(`${observation.identity || ""} ${observation.visualDescription || ""}`).join(" "),
      );
      return !(isMuseumPage && isGenericMuseumName && !isMuseumQuestion);
    })
    .map((record) => {
      const titleTerms = new Set(normalizeSearchTerms(
        [record.title, ...(Array.isArray(record.keywords) ? record.keywords : [])].join(" "),
      ).map((term) => term.replace(/^ال/, "")));
      const descriptionTerms = new Set(normalizeSearchTerms(record.description).map((term) => term.replace(/^ال/, "")));
      const titleMatches = queryTerms.filter((term) => titleTerms.has(term));
      const descriptionMatches = queryTerms.filter((term) => descriptionTerms.has(term));
      const distinctiveMatches = countDistinctiveScannerFeatures(queryTerms, descriptionTerms);
      return {
        record,
        titleMatches,
        descriptionMatches,
        distinctiveMatches,
        score: titleMatches.length * 4 + descriptionMatches.length + distinctiveMatches.length * 3,
      };
    })
    .sort((left, right) => right.score - left.score);
  if (catalog.length <= 20) {
    console.info("[Image scanner] Local catalog text scores:", ranked.slice(0, 5).map((candidate) => ({
      title: candidate.record.title,
      queryTerms,
      matchedTerms: candidate.descriptionMatches,
      distinctiveFeatureGroups: candidate.distinctiveMatches,
    })));
  }
  return ranked
    .filter((candidate) =>
      (candidate.distinctiveMatches >= 2 ||
        (candidate.titleMatches.length >= 2 && candidate.descriptionMatches.length >= 2)) &&
      candidate.descriptionMatches.length >= 2,
    )
    .slice(0, 3);
}

function cleanScannerArtifactName(value) {
  return String(value || "")
    .replace(/\s*[-–—]\s*(?:إكتشف|اكتشف)\s+الآثار(?:\s+المصرية)?(?:\s*[-–—].*)?$/iu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function hasCompleteArtifactIdentification(artifact, source, story, allowPublicReference = false) {
  return Boolean(
    meaningfulVisionText(artifact?.name) &&
    meaningfulVisionText(artifact?.location) &&
    meaningfulVisionText(story) &&
    source?.trusted === true &&
    typeof source?.url === "string" &&
    (scannerInstitutionalSourceUrlAllowed(source.url) ||
      (allowPublicReference && /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/i.test(source.url))) &&
    meaningfulVisionText(source?.title || source?.source),
  );
}

function hammingDistance(left, right) {
  if (!/^[0-9a-f]{32}$/i.test(left || "") || !/^[0-9a-f]{32}$/i.test(right || "")) {
    return 128;
  }
  let distance = 0;
  for (let index = 0; index < left.length; index += 2) {
    let difference = parseInt(left.slice(index, index + 2), 16) ^
      parseInt(right.slice(index, index + 2), 16);
    while (difference) {
      distance += difference & 1;
      difference >>= 1;
    }
  }
  return distance;
}

function findVisualFingerprintMatches(fingerprints) {
  if (!Array.isArray(fingerprints) || !fingerprints.length) return [];
  return EMBEDDED_VISUAL_FINGERPRINTS
    .map((entry) => ({
      entry,
      distance: Math.min(...fingerprints.map((fingerprint) =>
        hammingDistance(fingerprint, entry.fingerprint),
      )),
    }))
    .filter((match) => match.distance <= 12)
    .sort((left, right) => left.distance - right.distance)
    .slice(0, 5);
}

function cleanScannerSourceStory(value) {
  return String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s*(?:لتحميل|تحميل)\s+(?:مطوية|دليل)\s+(?:دليل\s+)?الزائرين[\s\S]*$/iu, "")
    .replace(/\s*(?:اضغط هنا|click here)\s*[!.؟]*\s*$/iu, "")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function officialTextCandidateArtifact(candidate) {
  const record = candidate?.record;
  if (!record) return null;
  const url = canonicalOfficialArchiveUrl(record.sourceUrl);
  if (!url) return null;
  const name = cleanScannerArtifactName(record.title);
  const description = cleanScannerSourceStory(record.description);
  const locationMatch = description.match(/(?:تقع|يقع|توجد|يوجد)\s+(?:ب|في)?\s*([^،؛.!؟]+)/i);
  const pageLocation = /\/(?:monuments|archaeological-sites)\//i.test(url) ? name : "";
  return {
    name,
    museum: String(record.museum || record.institution || record.repository || "").trim(),
    objectNumber: String(record.objectNumber || record.id || "").trim(),
    location: String(record.location || pageLocation || locationMatch?.[1] || "")
      .replace(/^(?:ب|في)\s*/u, "")
      .trim(),
    period: String(record.period || "").trim(),
    objectType: String(record.objectType || "").trim(),
    description,
    source: String(record.sourceTitle || "").trim(),
    similarity: null,
    url,
  };
}

const GENERIC_SCANNER_IDENTITY_TERMS = new Set([
  "statue", "mummy", "coffin", "sarcophagus", "temple", "tomb", "pyramid",
  "relief", "inscription", "hieroglyph", "artifact", "figure", "museum", "bust",
  "head", "face", "portrait", "king", "queen", "god", "goddess", "deity",
  "pharaoh", "royal", "egyptian", "ancient", "human", "woman", "man", "male", "female",
  "تمثال", "مومياء", "تابوت", "معبد", "مقبرة", "هرم", "نقش", "أثر", "اثر",
  "انسان", "رجل", "امرأة", "امراه", "ملك", "ملكه", "اله", "الهه", "فرعون",
  "مصري", "مصريه", "قديم", "قديمه",
]);

function scannerSpecificIdentityTerms(observation) {
  const visualIdentity = String(observation?.visualCandidateIdentity || observation?.identity || "").trim();
  return scannerCandidateTerms({ identity: visualIdentity })
    .filter((term) => term.length > 2 && !GENERIC_SCANNER_IDENTITY_TERMS.has(term));
}

function scannerSourceMatchesSpecificVisualIdentity(source, observation) {
  if (source?.trusted !== true || !source?.url) return false;
  if (!scannerSourceUrlAllowed(source.url)) return false;
  const identityTerms = scannerSpecificIdentityTerms(observation);
  if (!identityTerms.length) return false;
  const sourceTerms = new Set(normalizeSearchTerms(source.title || ""));
  return identityTerms.some((term) => sourceTerms.has(term));
}

function scannerCandidateMatchesSpecificVisualIdentity(candidate, observation) {
  const sourceUrl = candidate?.url || candidate?.sources?.[0]?.url;
  return scannerSourceMatchesSpecificVisualIdentity({
    title: candidate?.name || "",
    url: sourceUrl,
    trusted: true,
  }, observation);
}

function scannerSourceSupportsVisualIdentity(source, observation) {
  const visualEvidence = String(observation?.visualCandidateEvidence || observation?.identityEvidence || "").trim();
  return visualEvidence.length >= 12 && scannerSourceMatchesSpecificVisualIdentity(source, observation);
}

function scannerSourceBackedArtifact(source, observation, candidates, officialTextCandidates) {
  if (!source?.url) return null;
  const sourceUrl = String(source.url);
  const officialRecord = officialTextCandidates.find((item) =>
    canonicalOfficialArchiveUrl(item?.record?.sourceUrl) === sourceUrl,
  );
  if (officialRecord) return officialTextCandidateArtifact(officialRecord);

  const candidate = candidates.find((item) => item?.url === sourceUrl);
  const sourceTitle = cleanScannerArtifactName(source.title);
  const titleSupportsIdentity = scannerSourceSupportsVisualIdentity({
    title: sourceTitle,
    url: sourceUrl,
    snippet: "",
    trusted: true,
  }, observation);
  const name = cleanScannerArtifactName(
    candidate?.name ||
    (titleSupportsIdentity ? sourceTitle : "") ||
    observation.visualCandidateIdentity ||
    observation.identity,
  );
  if (!name) return null;

  let location = String(candidate?.currentLocation || candidate?.location || "").trim();
  if (!location && titleSupportsIdentity &&
      /\/(?:monuments|archaeological-sites)\//i.test(new URL(sourceUrl).pathname)) {
    location = name;
  }
  return {
    name,
    museum: String(candidate?.museum || "").trim(),
    currentLocation: String(candidate?.currentLocation || "").trim(),
    location,
    objectNumber: String(candidate?.objectNumber || "").trim(),
    period: String(candidate?.period || "").trim(),
    material: String(candidate?.material || "").trim(),
    description: cleanScannerSourceStory(candidate?.sourceText || source.snippet || ""),
    source: String(candidate?.source || source.source || new URL(sourceUrl).hostname).trim(),
    url: sourceUrl,
    similarity: Number.isFinite(candidate?.similarity) ? candidate.similarity : null,
  };
}

async function findCachedOfficialImages(record, maxImages = 3) {
  const imageUrls = Array.isArray(record.imageUrls) ? record.imageUrls : [];
  const officialImageUrls = imageUrls.filter((imageUrl) => {
    try {
      const url = new URL(imageUrl);
      return url.protocol === "https:" &&
        SCANNER_IMAGE_HOSTS.has(url.hostname) &&
        /\.(?:jpe?g|png|webp)$/i.test(url.pathname);
    } catch {
      return false;
    }
  });
  const localImageUrls = Array.isArray(record.localImageUrls) ? record.localImageUrls : [];
  const references = [];
  for (const imageUrl of officialImageUrls) {
    const imageIndex = imageUrls.indexOf(imageUrl);
    let localUrl = "";
    if (imageUrls.length === localImageUrls.length && localImageUrls[imageIndex]) {
      localUrl = localImageUrls[imageIndex];
    } else if (globalThis.crypto?.subtle) {
      const digest = await globalThis.crypto.subtle.digest(
        "SHA-1",
        new TextEncoder().encode(imageUrl),
      );
      const hash = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
      const candidateLocalUrl = `/egypt-monuments-images/${hash}.jpg`;
      if (localImageUrls.includes(candidateLocalUrl)) localUrl = candidateLocalUrl;
    }
    // Use the official original when no cached derivative exists.
    references.push({ imageUrl, localUrl });
    if (references.length >= maxImages) break;
  }
  return references;
}

async function loadOfficialCandidateImages(candidates, assets) {
  const tasks = [];
  const curatedFallbackMode = candidates.some((candidate) => candidate.curatedFallback);
  const selectedCandidates = curatedFallbackMode ? candidates.slice(0, 7) : candidates.slice(0, 3);
  for (const candidate of selectedCandidates) {
    const maxImages = curatedFallbackMode
      ? candidate.curatedFallback ? 1 : 2
      : 3;
    const references = await findCachedOfficialImages(candidate.record, maxImages);
    for (const reference of references) {
      tasks.push((async () => {
        let response = null;
        // The official URL is the source of truth for exact SHA-256 matching.
        // Cached local images may be resized/recompressed derivatives, so only
        // use them as a fallback when the original museum image is unavailable.
        try {
          response = await fetch(reference.imageUrl, { signal: AbortSignal.timeout(8000) });
        } catch {
          response = null;
        }
        if (!response?.ok && reference.localUrl && typeof assets?.fetch === "function") {
          try {
            response = await assets.fetch(new URL(reference.localUrl, "https://athara.local").toString());
          } catch {
            response = null;
          }
        }
        if (!response?.ok) return null;
        const contentType = response.headers.get("content-type") || "";
        if (!/^image\/(jpeg|png|webp)(?:;|$)/i.test(contentType)) return null;
        let buffer;
        try {
          buffer = await response.arrayBuffer();
        } catch {
          return null;
        }
        if (!buffer.byteLength || buffer.byteLength > 1_500_000) return null;
        return {
          item: candidate.record,
          imageUrl: reference.imageUrl,
          imageBytes: Array.from(new Uint8Array(buffer)),
        };
      })());
    }
  }
  const loaded = (await Promise.all(tasks)).filter(Boolean);
  return loaded.map((candidate, index) => ({ label: `R${index + 1}`, ...candidate }));
}

async function findExactOfficialImageMatch(imageBytes, candidates) {
  if (!globalThis.crypto?.subtle || !Array.isArray(candidates) || !candidates.length) return null;
  const digest = async (bytes) => new Uint8Array(await globalThis.crypto.subtle.digest(
    "SHA-256",
    new Uint8Array(bytes),
  ));
  const sourceHash = await digest(imageBytes);
  for (const candidate of candidates) {
    const referenceHash = await digest(candidate.imageBytes);
    if (sourceHash.length !== referenceHash.length) continue;
    let equal = true;
    for (let index = 0; index < sourceHash.length; index += 1) {
      if (sourceHash[index] !== referenceHash[index]) { equal = false; break; }
    }
    if (equal) return {
      item: candidate.item,
      url: candidate.item.sourceUrl,
      engine: "Exact official Ministry image fingerprint",
      similarity: 1,
    };
  }
  return null;
}

function officialVisualMatchResponse(
  officialVisualMatch,
  observation = null,
  mode = "objects",
  language = "ar",
) {
  const item = officialVisualMatch.item;
  const sourceStory = String(item.description || "").trim();
  const localizedDescription = language === "ar" ? String(item.descriptionAr || "").trim() : "";
  const catalogArtifact = officialTextCandidateArtifact({ record: item }) || {};
  const matchedName = language === "ar"
    ? (String(item.titleAr || "").trim() || catalogArtifact.nameAr || catalogArtifact.name || item.title)
    : (catalogArtifact.name || item.title);
  const matchedLocation = language === "ar"
    ? (String(item.locationAr || "").trim() || catalogArtifact.locationAr || catalogArtifact.location || item.location || item.currentLocation || "")
    : (catalogArtifact.location || item.location || item.currentLocation || "");
  const source = {
    title: language === "ar" ? (item.sourceTitleAr || item.sourceTitle) : item.sourceTitle,
    url: item.sourceUrl,
    snippet: localizedDescription || sourceStory,
    source: language === "ar" ? (item.sourceTitleAr || item.sourceTitle) : item.sourceTitle,
    trusted: true,
  };
  const completeIdentification = hasCompleteArtifactIdentification(
    { name: matchedName, location: matchedLocation, description: localizedDescription || sourceStory },
    source,
    localizedDescription || sourceStory,
    true,
  );
  const sources = [source];
  const exactOfficialFingerprint =
    officialVisualMatch.engine === "Exact official Ministry image fingerprint" ||
    officialVisualMatch.confirmed === true;
  const identificationStatus = exactOfficialFingerprint ? "confirmed" : "probable";
  const confidenceByField = {
    identity: exactOfficialFingerprint ? "high" : "medium",
    place: matchedLocation ? "medium" : "low",
    period: item.period ? "medium" : "low",
    ...(mode === "hieroglyphs"
      ? {
          inscription: observation?.confidenceByField?.inscription || "low",
          translation: observation?.confidenceByField?.translation || "low",
        }
      : {}),
  };
  const matchedObservation = {
    ...(observation || {}),
    identity: matchedName,
    place: matchedLocation,
    contextualStory: sourceStory,
  };
  const needsCloseup = mode === "hieroglyphs" && (
    !meaningfulVisionText(observation?.visibleText) ||
    !meaningfulVisionText(observation?.translation) ||
    confidenceLevel(observation?.confidenceByField?.translation || observation?.confidence) !== "high"
  );
  return {
    ok: true,
    analysis:
      reviewGroundedScannerResponse(
        mode === "hieroglyphs"
          ? formatScannerResult(matchedObservation, sources, mode, language, confidenceByField)
          : sourceStory || item.description || "",
        sources,
      ),
    sourceStory,
    ...(localizedDescription ? { localizedDescription } : {}),
    sources,
    trustedSourcesAvailable: true,
    wikipediaAvailable: null,
    resultType: completeIdentification
      ? exactOfficialFingerprint ? "reference_match" : "probable"
      : "unverified",
    identificationStatus: completeIdentification ? identificationStatus : "unverified",
    reverseImageSearchStatus: "match",
    confidence: exactOfficialFingerprint ? "high" : "medium",
    confidenceByField,
    ...(mode === "hieroglyphs" ? { hieroglyphsNeedCloseup: needsCloseup } : {}),
    referenceId: item.id,
    referenceImages: Array.isArray(item.localImageUrls) ? item.localImageUrls : [],
    matchedOfficialUrl: officialVisualMatch.url,
    visualDescription: observation ? scannerVisualDescription(observation) : "",
    completeIdentification,
    ...(completeIdentification
      ? {
          matchedArtifact: {
            name: matchedName,
            museum: catalogArtifact.museum || item.museum || "",
            location: matchedLocation,
            objectNumber: catalogArtifact.objectNumber || item.objectNumber || item.id,
            url: officialVisualMatch.url,
            similarity: Math.round(officialVisualMatch.similarity * 1000) / 1000,
          },
        }
      : {}),
    visualMatchMethod: officialVisualMatch.engine || "Multimodal official catalog comparison",
    model: "ATHARA Official Visual Search",
  };
}

async function compareWithOfficialCatalogPhotos(imageBytes, candidates, apiKey, model, threshold) {
  if (!apiKey || !candidates.length || imageBytes.length > 2_000_000) return null;
  const parts = [
    {
      text: `الصورة الأولى هي صورة الزائر. الصور التالية صور مرجعية من كتالوج وزارة السياحة والآثار، ولكل صورة رمز قصير قبلها. قارن الصور بصريًا فقط. لا تعتبر التشابه العام أو كونها آثارًا مصرية تطابقًا، ولا تستخدم معرفتك السابقة بالأسماء أو العصور. أعد JSON فقط بالشكل {"matchId":"R1 إلى R9 أو none","similarity":0.0,"visualEvidence":["علامة مرئية مميزة أولى","علامة مرئية مميزة ثانية"]}. similarity تقدير بصري من 0 إلى 1 وليس CLIP أو قياسًا رياضيًا؛ امنح ${threshold} أو أعلى فقط عند تطابق واضح لعلامتين بصريتين مميزتين على الأقل.`,
    },
    { inlineData: { mimeType: detectImageMimeType(imageBytes), data: bytesToBase64(imageBytes) } },
  ];
  for (const candidate of candidates) {
    parts.push({ text: `الصورة المرجعية ${candidate.label}:` });
    parts.push({
      inlineData: {
        mimeType: detectImageMimeType(candidate.imageBytes),
        data: bytesToBase64(candidate.imageBytes),
      },
    });
  }
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 300 },
      }),
      signal: AbortSignal.timeout(10_000),
    },
  );
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error?.message || `Gemini catalog comparison returned HTTP ${response.status}`);
  const text = payload?.candidates?.[0]?.content?.parts?.map((part) => part?.text || "").join("") || "";
  const jsonText = text.match(/\{[\s\S]*\}/)?.[0];
  if (!jsonText) return null;
  let result;
  try {
    result = JSON.parse(jsonText);
  } catch {
    return null;
  }
  const similarity = Number(result.similarity);
  if (
    !Number.isFinite(similarity) ||
    similarity < threshold ||
    similarity > 1 ||
    !Array.isArray(result.visualEvidence) ||
    result.visualEvidence.filter((item) => typeof item === "string" && item.trim()).length < 2
  ) {
    return null;
  }
  const matched = candidates.find((candidate) => candidate.label === result.matchId);
  return matched
    ? {
        item: matched.item,
        url: matched.item.sourceUrl,
        engine: "Gemini official catalog comparison",
        similarity,
      }
    : null;
}

function scannerMatchThreshold(env) {
  const configured = env.SCANNER_MATCH_THRESHOLD;
  if (configured === undefined || configured === null || configured === "") {
    return DEFAULT_SCANNER_MATCH_THRESHOLD;
  }
  const threshold = Number(configured);
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) {
    throw new Error("SCANNER_MATCH_THRESHOLD must be a number from 0 to 1.");
  }
  return threshold;
}

function scannerIndexThreshold(env) {
  const threshold = Number(env.SCANNER_INDEX_MATCH_THRESHOLD ?? 0.85);
  return Number.isFinite(threshold) && threshold >= 0 && threshold <= 1 ? threshold : 0.85;
}

function scannerProbableThreshold(env) {
  const threshold = Number(env.SCANNER_PROBABLE_THRESHOLD ?? 0.9);
  return Number.isFinite(threshold) && threshold >= 0 && threshold <= 1 ? threshold : 0.9;
}

function scannerSourceUrlAllowed(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && SCANNER_ALLOWED_SOURCE_DOMAINS.some(
      (domain) => url.hostname === domain || url.hostname.endsWith(`.${domain}`),
    );
  } catch {
    return false;
  }
}

async function searchScannerIndex(env, imageBytes) {
  const baseUrl = typeof env.SCANNER_INDEX_URL === "string" ? env.SCANNER_INDEX_URL.trim() : "";
  if (!baseUrl) return { results: [], topTwoSameEntity: false, configured: false, available: false, itemCount: 0 };
  const timeoutValue = Number(env.SCANNER_INDEX_TIMEOUT_MS ?? 12_000);
  const timeout = Number.isFinite(timeoutValue) && timeoutValue > 0 ? Math.min(timeoutValue, 30_000) : 12_000;
  try {
    const response = await fetch(new URL("/search", baseUrl), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        imageBase64: bytesToBase64(imageBytes),
        mimeType: detectImageMimeType(imageBytes),
        topK: 5,
      }),
      signal: AbortSignal.timeout(timeout),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) throw new Error(payload?.detail || `FAISS index returned HTTP ${response.status}`);
    const results = Array.isArray(payload?.results)
      ? payload.results.filter((item) => item && typeof item.entityId === "string" && item.metadata)
          .map((item) => ({
            entityId: item.entityId,
            similarity: Number(item.similarity),
            metadata: item.metadata,
          }))
          .filter((item) => Number.isFinite(item.similarity))
          .slice(0, 5)
      : [];
    console.info("[Image scanner] FAISS top results:", results.map((item) => ({
      name: item.metadata.title_ar || item.metadata.title_en || item.entityId,
      entityId: item.entityId,
      similarity: item.similarity,
      source: item.metadata.source,
    })));
    return {
      results,
      topTwoSameEntity: payload?.topTwoSameEntity === true,
      configured: true,
      available: true,
      itemCount: Number(payload?.items) || 0,
    };
  } catch (error) {
    console.error(`[Image scanner] FAISS lookup failed: ${String(error?.message || error)}`);
    return { results: [], topTwoSameEntity: false, configured: true, available: false, itemCount: 0 };
  }
}

function scannerIndexArtifactResult(indexHit) {
  const metadata = indexHit.metadata;
  const title = String(metadata.title_ar || metadata.title_en || "").trim();
  const pageUrl = String(metadata.page_url || "").trim();
  if (!title || !scannerInstitutionalSourceUrlAllowed(pageUrl)) return null;
  const description = String(metadata.description || "").trim();
  const location = [metadata.institution, metadata.city, metadata.country]
    .filter((part) => typeof part === "string" && part.trim())
    .join(", ");
  const artifact = {
    name: title,
    museum: String(metadata.institution || "").trim(),
    objectNumber: String(metadata.accession_number || "").trim(),
    location,
    period: String(metadata.period || "").trim(),
    objectType: String(metadata.object_type || "").trim(),
    description,
    similarity: Math.round(indexHit.similarity * 1000) / 1000,
    source: String(metadata.source || "").trim(),
    url: pageUrl,
  };
  const source = {
    title,
    url: pageUrl,
    snippet: description,
    source: artifact.source,
    trusted: true,
  };
  if (!hasCompleteArtifactIdentification(artifact, source, description)) return null;
  return {
    ok: true,
    analysis: description,
    resultType: "probable",
    identificationStatus: "probable",
    reverseImageSearchStatus: "match",
    confidence: "medium",
    confidenceByField: {
      identity: "medium",
      place: location ? "medium" : "low",
      period: artifact.period ? "medium" : "low",
    },
    matchedArtifact: artifact,
    sources: [source],
    completeIdentification: true,
    candidates: [],
    visualMatchMethod: "OpenCLIP ViT-B-32 + FAISS; probable visual candidate",
  };
}

function scannerIndexCandidates(indexResult) {
  return (indexResult?.results || []).flatMap((hit) => {
    const metadata = hit.metadata || {};
    const name = String(metadata.title_ar || metadata.title_en || "").trim();
    const url = String(metadata.page_url || "").trim();
    if (!name || !scannerInstitutionalSourceUrlAllowed(url)) return [];
    return [{
      name,
      museum: String(metadata.institution || "").trim(),
      objectNumber: String(metadata.accession_number || "").trim(),
      url,
      similarity: Math.round(hit.similarity * 1000) / 1000,
      source: String(metadata.source || "").trim(),
      sourceText: String(metadata.description || "").trim(),
      entityId: hit.entityId,
    }];
  }).slice(0, 5);
}

function openScannerCandidateArtifact(candidate) {
  if (!candidate || !scannerInstitutionalSourceUrlAllowed(candidate.url)) return null;
  return {
    name: cleanScannerArtifactName(candidate.name),
    museum: candidate.museum || "",
    objectNumber: candidate.objectNumber || "",
    currentLocation: candidate.currentLocation || "",
    location: candidate.currentLocation || "",
    period: candidate.period || "",
    objectType: "",
    description: cleanScannerSourceStory(candidate.sourceText || ""),
    source: candidate.source || "",
    similarity: null,
    url: candidate.url,
  };
}

async function summarizeTrustedSourceText(env, sourceText, language) {
  const text = String(sourceText || "").trim().slice(0, 6000);
  const key = typeof env.SCANNER_GROQ_API_KEY === "string" ? env.SCANNER_GROQ_API_KEY.trim() : "";
  if (!text || !key) return "";
  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: typeof env.SCANNER_GROQ_MODEL === "string" && env.SCANNER_GROQ_MODEL.trim() ? env.SCANNER_GROQ_MODEL.trim() : "qwen/qwen3.8-27b",
        temperature: 0,
        max_tokens: 300,
        messages: [{ role: "user", content: `اكتب وصفًا موجزًا للنص المرجعي التالي بلغة ${LANGUAGES[language]} فقط. لا تضف أي معلومة من معرفتك، وحافظ بدقة على نوع القطعة وأسماء الأشخاص والعلاقات بينهم والعدد والجنس والنفي والتواريخ والمكان ودرجة اليقين. لا تحوّل احتمالًا إلى حقيقة ولا تستنتج قصة أو وظيفة غير مذكورة. أعد الوصف فقط.\n\n${text}` }],
      }),
      signal: AbortSignal.timeout(4_000),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) throw new Error(payload?.error?.message || `Groq returned HTTP ${response.status}`);
    return payload?.choices?.[0]?.message?.content?.trim() || "";
  } catch (error) {
    console.error(`[Image scanner] Source-only summary failed: ${String(error?.message || error)}`);
    return "";
  }
}

function configuredGeminiVisionModel(env) {
  return typeof env.SCANNER_GEMINI_VISION_MODEL === "string" && env.SCANNER_GEMINI_VISION_MODEL.trim()
    ? env.SCANNER_GEMINI_VISION_MODEL.trim()
    : "gemini-3.8-flash";
}

function scannerVisualDescription(observation) {
  return {
    object_type: observation.objectType || observation.visualDescription || "",
    material: observation.material || "",
    symbols: Array.isArray(observation.symbols) ? observation.symbols : [],
    style: observation.style || "",
    possible_location: observation.possibleLocation || observation.placeType || "",
    visualDescription: observation.visualDescription || "",
    identity: observation.identity || "",
    possibilities: Array.isArray(observation.possibilities)
      ? observation.possibilities.slice(0, 3)
      : [],
    printedLabels: observation.printedLabels || "",
    printedTextTranslation: observation.printedTextTranslation || "",
    visibleText: observation.visibleText || "",
    transliteration: observation.transliteration || "",
    translation: observation.translation || "",
    signAnalysis: observation.signAnalysis || "",
    interpretation: observation.interpretation || "",
    identityEvidence: observation.identityEvidence || "",
    objectOrTextPurpose: observation.objectOrTextPurpose || "",
    scriptType: observation.scriptType || "",
  };
}

function scannerSearchQueries(observation) {
  const identityTerms = [
    observation.identity,
    observation.visualCandidateIdentity,
    ...(Array.isArray(observation.candidateIdentities) ? observation.candidateIdentities : []),
    ...(Array.isArray(observation.possibilities) ? observation.possibilities : []),
  ];
  const searchTerms = [
    ...(Array.isArray(observation.searchTerms) ? observation.searchTerms : []),
    ...(Array.isArray(observation.keywords) ? observation.keywords : []),
    ...identityTerms,
  ]
    .filter((term) => typeof term === "string" && term.trim())
    .map((term) => term.trim())
    .filter((term, index, list) => list.indexOf(term) === index)
    .slice(0, 8);
  const visualTerms = [
    ...identityTerms,
    observation.objectType,
    observation.material,
    ...(Array.isArray(observation.symbols) ? observation.symbols : []),
    observation.style,
    observation.visualDescription,
    observation.possibleLocation,
  ]
    .filter((term) => typeof term === "string" && term.trim())
    .map((term) => term.trim())
    .filter((term, index, list) => list.indexOf(term) === index);
  return [...new Set([searchTerms.join(" "), visualTerms.join(" ")])]
    .filter(Boolean)
    .map((query) => query.slice(0, 180))
    .slice(0, 2);
}

function makeScannerCandidate(candidate) {
  if (!candidate || typeof candidate.name !== "string" || !candidate.name.trim()) return null;
  let pageUrl;
  let imageUrl;
  try {
    pageUrl = new URL(candidate.url);
    imageUrl = new URL(candidate.imageUrl);
  } catch {
    return null;
  }
  if (
    pageUrl.protocol !== "https:" ||
    imageUrl.protocol !== "https:" ||
    !SCANNER_IMAGE_HOSTS.has(imageUrl.hostname) ||
    !scannerInstitutionalSourceUrlAllowed(pageUrl.href)
  ) {
    return null;
  }
  return {
    name: candidate.name.trim().slice(0, 240),
    museum: String(candidate.museum || "").trim().slice(0, 160),
    objectNumber: String(candidate.objectNumber || "").trim().slice(0, 100),
    url: pageUrl.href,
    imageUrl: imageUrl.href,
    source: String(candidate.source || "").trim().slice(0, 100),
    currentLocation: String(candidate.currentLocation || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 240),
    findSpot: String(candidate.findSpot || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 240),
    period: String(candidate.period || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 240),
    material: String(candidate.material || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 240),
    provenance: String(candidate.provenance || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 1200),
    didYouKnow: String(candidate.didYouKnow || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 1200),
    sourceText: String(candidate.sourceText || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 6000),
  };
}

async function scannerJson(url, label) {
  const response = await fetch(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`${label} returned HTTP ${response.status}`);
  return response.json();
}

async function searchMetScannerCandidates(query) {
  const searchUrl = new URL("https://collectionapi.metmuseum.org/public/collection/v1.1/search");
  searchUrl.search = new URLSearchParams({
    departmentId: "10",
    q: query,
    hasImages: "true",
    limit: "4",
  }).toString();
  const search = await scannerJson(searchUrl, "Met collection search");
  const ids = (Array.isArray(search.objectIDs) ? search.objectIDs : []).slice(0, 4);
  const records = await Promise.allSettled(ids.map(async (id) => {
    const item = await scannerJson(
      `https://collectionapi.metmuseum.org/public/collection/v1/objects/${encodeURIComponent(id)}`,
      "Met object lookup",
    );
    return makeScannerCandidate({
      name: item.title,
      museum: "The Metropolitan Museum of Art",
      objectNumber: item.accessionNumber,
      url: item.objectURL,
      imageUrl: item.primaryImageSmall || item.primaryImage,
      source: "The Metropolitan Museum of Art",
      sourceText: [
        item.objectDescription,
        item.culture,
        item.period,
        item.objectDate,
        item.medium,
      ].filter(Boolean).join(" "),
    });
  }));
  return records
    .filter((result) => result.status === "fulfilled" && result.value)
    .map((result) => result.value);
}

async function searchClevelandScannerCandidates(query) {
  const url = new URL("https://openaccess-api.clevelandart.org/api/artworks/");
  url.search = new URLSearchParams({
    q: query,
    department: "Egyptian and Ancient Near Eastern Art",
    cc0: "",
    has_image: "1",
    limit: "5",
  }).toString();
  const data = await scannerJson(url, "Cleveland collection search");
  return (Array.isArray(data?.data) ? data.data : []).map((item) => makeScannerCandidate({
    name: item.title,
    museum: "Cleveland Museum of Art",
    objectNumber: item.accession_number,
    url: item.url,
    imageUrl: item.images?.web?.url,
    source: "Cleveland Museum of Art",
    sourceText: [item.description, item.tombstone, item.culture?.join(" "), item.creation_date]
      .filter(Boolean).join(" "),
  })).filter(Boolean);
}

async function searchClevelandByImage(imageBytes) {
  try {
    const mimeType = detectImageMimeType(imageBytes);
    const extension = mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg";
    const form = new FormData();
    form.set("file", new Blob([new Uint8Array(imageBytes)], { type: mimeType }), `athara-upload.${extension}`);
    const response = await fetch("https://openaccess-api.clevelandart.org/api/artworks", {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) throw new Error(`Cleveland image similarity returned HTTP ${response.status}`);
    const payload = await response.json();
    const candidates = (Array.isArray(payload?.data) ? payload.data : [])
      .map((item) => makeScannerCandidate({
        name: item.title,
        museum: "Cleveland Museum of Art",
        objectNumber: item.accession_number,
        url: item.url,
        imageUrl: item.images?.web?.url || item.images?.print?.url,
        source: "Cleveland Museum of Art — image similarity",
        currentLocation: item.current_location,
        findSpot: item.find_spot,
        period: item.creation_date || item.culture,
        material: item.technique || item.support_materials,
        provenance: item.provenance,
        didYouKnow: item.did_you_know || item.artlens_description,
        sourceText: [
          item.description,
          item.tombstone,
          item.did_you_know,
          item.artlens_description,
          item.early_education_description,
          item.creation_date,
          item.culture,
          item.technique,
          item.support_materials,
          item.provenance,
          item.exhibitions,
          item.citations,
        ].filter(Boolean).join(" "),
      }))
      .filter(Boolean)
      .slice(0, 12);
    console.info("[Image scanner] Cleveland image-similarity retrieval:", {
      returned: candidates.length,
      hasCatalogRecords: candidates.length > 0,
    });
    return { candidates, available: true };
  } catch (error) {
    console.error(`[Image scanner] Cleveland image-similarity retrieval failed: ${String(error?.message || error).slice(0, 180)}`);
    return { candidates: [], available: false };
  }
}

async function searchArtInstituteScannerCandidates(query) {
  const url = new URL("https://api.artic.edu/api/v1/artworks/search");
  url.search = new URLSearchParams({
    q: query,
    limit: "5",
    "query[term][is_public_domain]": "true",
    fields: "id,title,artist_title,date_display,medium_display,place_of_origin,description,image_id,is_public_domain,main_reference_number",
  }).toString();
  const data = await scannerJson(url, "Art Institute of Chicago collection search");
  return (Array.isArray(data?.data) ? data.data : [])
    .filter((item) => {
      if (!item?.image_id || item?.is_public_domain !== true) return false;
      const recordText = [item.title, item.artist_title, item.place_of_origin, item.description].filter(Boolean).join(" ");
      return /egypt|egyptian|pharaoh|nubia|thebes|ancient near east|مصر|مصري|فرعوني|طيبة|النوبة/i.test(recordText);
    })
    .map((item) => makeScannerCandidate({
      name: item.title,
      museum: "Art Institute of Chicago",
      objectNumber: item.main_reference_number || String(item.id || ""),
      url: `https://www.artic.edu/artworks/${item.id}`,
      imageUrl: `https://www.artic.edu/iiif/2/${encodeURIComponent(item.image_id)}/full/400,/0/default.jpg`,
      source: "Art Institute of Chicago",
      period: item.date_display,
      material: item.medium_display,
      sourceText: [
        item.description,
        item.artist_title,
        item.date_display,
        item.medium_display,
        item.place_of_origin,
        item.main_reference_number,
      ].filter(Boolean).join(" "),
    }))
    .filter(Boolean);
}

async function searchWikipediaScannerCandidates(query, language) {
  const url = new URL(`https://${language}.wikipedia.org/w/api.php`);
  url.search = new URLSearchParams({
    action: "query",
    generator: "search",
    gsrsearch: query,
    gsrnamespace: "0",
    gsrlimit: "5",
    prop: "pageimages|extracts|info",
    inprop: "url",
    exintro: "1",
    explaintext: "1",
    piprop: "thumbnail",
    pithumbsize: "640",
    format: "json",
  }).toString();
  const data = await scannerJson(url, `Wikipedia ${language} search`);
  return Object.values(data?.query?.pages || {}).map((page) => makeScannerCandidate({
    name: page.title,
    museum: "",
    objectNumber: "",
    url: page.fullurl || `https://${language}.wikipedia.org/wiki/${encodeURIComponent(String(page.title || "").replace(/ /g, "_"))}`,
    imageUrl: page.thumbnail?.source,
    source: `Wikipedia (${language})`,
    sourceText: page.extract || "",
  })).filter(Boolean);
}

async function searchCommonsScannerCandidates(query) {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.search = new URLSearchParams({
    action: "query",
    generator: "search",
    gsrsearch: query,
    gsrnamespace: "6",
    gsrlimit: "6",
    prop: "imageinfo",
    iiprop: "url|extmetadata",
    iiurlwidth: "640",
    format: "json",
  }).toString();
  const data = await scannerJson(url, "Wikimedia Commons search");
  return Object.values(data?.query?.pages || {})
    .map((page) => {
      const info = page?.imageinfo?.[0] || {};
      const metadata = info.extmetadata || {};
      const title = String(page?.title || "").replace(/^File:/, "");
      return makeScannerCandidate({
        name: title.replace(/\.(?:jpe?g|png|webp|tiff?)$/i, ""),
        museum: metadata.Institution?.value || "",
        url: `https://commons.wikimedia.org/wiki/${encodeURIComponent(String(page?.title || "").replace(/ /g, "_"))}`,
        imageUrl: info.thumburl || info.url,
        source: "Wikimedia Commons",
        sourceText: metadata.ImageDescription?.value || "",
      });
    })
    .filter(Boolean);
}

async function searchWikidataScannerCandidates(query) {
  const searchUrl = new URL("https://www.wikidata.org/w/api.php");
  searchUrl.search = new URLSearchParams({
    action: "wbsearchentities",
    search: query,
    language: "en",
    limit: "5",
    format: "json",
  }).toString();
  const search = await scannerJson(searchUrl, "Wikidata search");
  const ids = (Array.isArray(search.search) ? search.search : [])
    .map((item) => item?.id)
    .filter((id) => typeof id === "string" && /^Q\d+$/.test(id));
  if (!ids.length) return [];
  const detailsUrl = new URL("https://www.wikidata.org/w/api.php");
  detailsUrl.search = new URLSearchParams({
    action: "wbgetentities",
    ids: ids.join("|"),
    props: "labels|descriptions|claims",
    languages: "en|ar",
    format: "json",
  }).toString();
  const details = await scannerJson(detailsUrl, "Wikidata entity lookup");
  const entities = details.entities || {};
  const collectionIds = [...new Set(Object.values(entities)
    .map((entity) => entity?.claims?.P195?.[0]?.mainsnak?.datavalue?.value?.id)
    .filter((id) => typeof id === "string" && /^Q\d+$/.test(id)))];
  const collections = {};
  if (collectionIds.length) {
    const collectionUrl = new URL("https://www.wikidata.org/w/api.php");
    collectionUrl.search = new URLSearchParams({
      action: "wbgetentities",
      ids: collectionIds.join("|"),
      props: "labels",
      languages: "en|ar",
      format: "json",
    }).toString();
    const collectionData = await scannerJson(collectionUrl, "Wikidata collection lookup");
    for (const [id, entity] of Object.entries(collectionData.entities || {})) {
      collections[id] = entity.labels?.en?.value || entity.labels?.ar?.value || "";
    }
  }
  return Object.entries(entities).map(([id, entity]) => {
    const claims = entity?.claims || {};
    const imageName = claims.P18?.[0]?.mainsnak?.datavalue?.value;
    if (typeof imageName !== "string") return null;
    const label = entity.labels?.en?.value || entity.labels?.ar?.value || "";
    const collection = claims.P195?.[0]?.mainsnak?.datavalue?.value?.id || "";
    return makeScannerCandidate({
      name: label,
      museum: collections[collection] || "",
      objectNumber: claims.P217?.[0]?.mainsnak?.datavalue?.value || "",
      url: `https://www.wikidata.org/wiki/${id}`,
      imageUrl: `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(imageName)}?width=640`,
      source: "Wikidata",
      sourceText: entity.descriptions?.en?.value || entity.descriptions?.ar?.value || "",
    });
  }).filter(Boolean);
}

async function searchOpenScannerCandidates(observation, language = "en") {
  const hasSpecificIdentity = Boolean(meaningfulVisionText(observation.identity || observation.visualCandidateIdentity));
  const queries = scannerSearchQueries(observation).slice(0, hasSpecificIdentity ? 1 : 2);
  if (!queries.length) return { candidates: [], availableSources: 0, failedSources: 0 };
  const providers = queries.flatMap((query) => [
    [`Met (${query})`, () => searchMetScannerCandidates(query)],
    [`Cleveland (${query})`, () => searchClevelandScannerCandidates(query)],
    [`Art Institute of Chicago (${query})`, () => searchArtInstituteScannerCandidates(query)],
    [`Wikimedia Commons (${query})`, () => searchCommonsScannerCandidates(query)],
  ]);
  const results = await Promise.allSettled(providers.map(([, search]) => search()));
  const candidates = [];
  let availableSources = 0;
  let failedSources = 0;
  results.forEach((result, index) => {
    if (result.status === "fulfilled") {
      availableSources += 1;
      candidates.push(...result.value);
      return;
    }
    failedSources += 1;
    console.error(`[Image scanner] ${providers[index][0]} search failed: ${String(result.reason?.message || result.reason).slice(0, 180)}`);
  });
  const rankedCandidates = [...new Map(candidates.map((candidate) => [candidate.url, candidate])).values()].slice(0, 10);
  console.info("[Image scanner] Source searches completed:", {
    queries,
    checked: providers.map(([name], index) => ({
      source: name,
      status: results[index]?.status === "fulfilled" ? "available" : "failed",
    })),
    availableSources,
    failedSources,
    candidateCount: rankedCandidates.length,
  });
  return {
    candidates: rankedCandidates,
    availableSources,
    failedSources,
  };
}


function scannerGroundedResearchQueries(observation, language = "en") {
  const strings = (values) => (Array.isArray(values) ? values : [])
    .filter((value) => typeof value === "string" && value.trim())
    .map((value) => value.trim().replace(/\s+/g, " "));
  const identity = [
    observation?.visualCandidateIdentity,
    observation?.identity,
    ...strings(observation?.possibilities),
    ...strings(observation?.searchTerms),
    observation?.printedLabels,
    observation?.visibleText,
  ].filter((value) => typeof value === "string" && value.trim());
  const visual = [
    observation?.objectType,
    observation?.material,
    observation?.style,
    ...strings(observation?.symbols),
    ...strings(observation?.keywords),
    observation?.visualDescription,
    observation?.sceneDescription,
  ].filter((value) => typeof value === "string" && value.trim());
  const text = [observation?.printedLabels, observation?.visibleText, observation?.transliteration]
    .filter((value) => typeof value === "string" && value.trim());
  const aliases = [
    ["نفتيس", "Nephthys Nebthet"], ["نبت حوت", "Nephthys"],
    ["أوزير", "Osiris"], ["اوزير", "Osiris"], ["إيزيس", "Isis"], ["ايزيس", "Isis"],
    ["أنوبيس", "Anubis"], ["انوبس", "Anubis"], ["بتاح", "Ptah"], ["سخمت", "Sekhmet"],
    ["حتحور", "Hathor"], ["باستت", "Bastet"], ["تحوت", "Thoth"], ["حورس", "Horus"],
    ["آمون", "Amun"], ["امون", "Amun"],
  ];
  const expand = (values) => values.flatMap((value) => [
    value,
    ...aliases.filter(([needle]) => value.toLowerCase().includes(needle.toLowerCase())).map(([, alias]) => alias),
  ]);
  const unique = (values) => [...new Set(expand(values).map((value) => value.trim()).filter(Boolean))];
  const suffix = language === "ar"
    ? "سجل قطعة أثرية مصرية قديمة كتالوج متحف رسمي"
    : "ancient Egyptian artifact official museum collection catalogue record";
  return [
    unique(identity).slice(0, 8),
    unique(visual).slice(0, 10),
    unique(text).slice(0, 5),
  ]
    .filter((values) => values.length)
    .map((values) => (values.join(" ") + " " + suffix).replace(/\s+/g, " ").trim().slice(0, 420))
    .filter((query, index, all) => query.length > suffix.length + 8 && all.indexOf(query) === index)
    .slice(0, 3);
}

function scannerGroundedResearchQuery(observation, language = "en") {
  return scannerGroundedResearchQueries(observation, language).join("\n");
}

function scannerUrlsFromText(value) {
  const text = String(value || "");
  const markdown = [...text.matchAll(/\[([^\]]{2,160})\]\((https:\/\/[^\s)]+)\)/g)]
    .map((m) => ({ title: m[1].trim(), url: m[2].replace(/[.,;]+$/, "") }));
  const plain = [...text.matchAll(/https:\/\/[^\s<>"')\]]+/g)]
    .map((m) => ({ title: "", url: m[0].replace(/[.,;]+$/, "") }));
  return [...new Map([...markdown, ...plain].map((x) => [x.url, x])).values()];
}

async function searchWithGeminiGrounding(query, apiKey, model) {
  const queryList = String(query || "").split("\n").map((item) => item.trim()).filter(Boolean).slice(0, 3);
  const prompt = "نفّذ بحث Google Search لكل زاوية بحث مناسبة من القائمة التالية، ولا تكتفِ بأول نتيجة:\n" +
    queryList.map((item, index) => (index + 1) + ". " + item).join("\n") +
    ". ابحث عن سجل القطعة نفسه في كتالوج وزارة السياحة والآثار المصرية أو المتاحف الرسمية. جرّب الاسم العربي والإنجليزي والتهجئات البديلة والسمات المميزة. استبعد الصفحة الرئيسية والأسئلة والشروط والأخبار وصفحات العصور العامة. أرجع عناوين وروابط السجلات الأصلية وما يؤكده كل سجل. لا تخترع اسمًا أو متحفًا أو تاريخًا.";
  const response = await fetchVisionWithRetry("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({ model, input: prompt, tools: [{ type: "google_search" }] }),
  }, { provider: "Gemini Google Search grounding", timeoutMs: 12_000 });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error?.message || "Gemini search HTTP " + response.status);
  const blocks = [], citations = [], issuedQueries = [], structuredEntries = [];
  for (const step of Array.isArray(payload?.steps) ? payload.steps : []) {
    if (step?.type === "google_search_call" && Array.isArray(step.arguments?.queries)) {
      issuedQueries.push(...step.arguments.queries.filter((item) => typeof item === "string"));
    }
    if (step?.type === "google_search_result") {
      structuredEntries.push(...scannerStructuredSearchEntries(step.result || step));
    }
    if (step?.type !== "model_output") continue;
    for (const part of Array.isArray(step.content) ? step.content : []) {
      if (typeof part?.text === "string") blocks.push(part.text);
      for (const annotation of Array.isArray(part?.annotations) ? part.annotations : []) {
        const url = annotation?.url || annotation?.uri;
        if (annotation?.type === "url_citation" && typeof url === "string") {
          citations.push({ title: annotation.title || "", url });
        }
      }
    }
  }
  const summary = blocks.join("\n") || String(payload?.output_text || "");
  return {
    entries: [...new Map([
      ...structuredEntries,
      ...citations,
      ...scannerUrlsFromText(summary),
    ].map((item) => [item.url, item])).values()],
    summary,
    issuedQueries: [...new Set(issuedQueries)].slice(0, 6),
  };
}

function scannerStructuredSearchEntries(value) {
  const entries = [];
  const visited = new Set();
  const visit = (node, depth = 0) => {
    if (!node || typeof node !== "object" || depth > 6 || visited.has(node)) return;
    visited.add(node);
    if (Array.isArray(node)) {
      for (const item of node.slice(0, 40)) visit(item, depth + 1);
      return;
    }
    const url = [node.url, node.uri, node.link].find((item) =>
      typeof item === "string" && /^https:\/\//i.test(item));
    if (url) {
      const title = [node.title, node.page_title, node.name].find((item) =>
        typeof item === "string" && item.trim()) || "";
      const snippet = [node.content, node.snippet, node.description, node.text, node.excerpt]
        .find((item) => typeof item === "string" && item.trim()) || "";
      entries.push({ title, url, snippet: String(snippet).slice(0, 1200) });
    }
    for (const key of [
      "executed_tools", "browser_results", "search_results", "results",
      "items", "sources", "citations", "annotations", "output",
    ]) {
      if (node[key] !== undefined) visit(node[key], depth + 1);
    }
  };
  visit(value);
  return [...new Map(entries.map((entry) => [entry.url, entry])).values()].slice(0, 30);
}

async function searchWithGroqBrowser(query, apiKey, model) {
  const supportedModels = new Set([
    "openai/gpt-oss-20b",
    "openai/gpt-oss-120b",
    "openai/gpt-oss-safeguard-20b",
  ]);
  const browserModel = supportedModels.has(model) ? model : "openai/gpt-oss-20b";
  const queryList = String(query || "").split("\n").map((item) => item.trim()).filter(Boolean).slice(0, 3);
  const prompt = "Use browser search for each of these search angles and return original museum/antiquities object catalogue pages, not broad articles:\n" +
    queryList.map((item, index) => (index + 1) + ". " + item).join("\n") +
    "\nPrioritize the Egyptian Ministry of Tourism and Antiquities and official museum collections. Return the page title, exact URL, and catalogue facts actually stated. Ignore home, FAQ, terms, events, and broad historical-period pages. Do not invent catalogue records.";
  const response = await fetchVisionWithRetry("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + apiKey },
    body: JSON.stringify({
      model: browserModel,
      temperature: 1,
      max_completion_tokens: 1800,
      reasoning_effort: "low",
      tool_choice: "required",
      tools: [{ type: "browser_search" }],
      messages: [{ role: "user", content: prompt }],
    }),
  }, { provider: "Groq browser search", timeoutMs: 12_000 });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error?.message || "Groq search HTTP " + response.status);
  const message = payload?.choices?.[0]?.message || {};
  const summary = typeof message.content === "string" ? message.content.trim() : "";
  const structuredEntries = scannerStructuredSearchEntries(message);
  const payloadEntries = scannerStructuredSearchEntries(payload);
  const entries = [...new Map([
    ...structuredEntries,
    ...payloadEntries,
    ...scannerUrlsFromText(summary),
  ].map((entry) => [entry.url, entry])).values()];
  if (!summary && !entries.length) throw new Error("Groq browser search returned no text or structured results.");
  return { entries, summary, model: browserModel };
}

async function searchWithCloudflareWebSearch(env, query) {
  if (typeof env.AI?.websearch !== "function") throw new Error("Cloudflare Web Search binding unavailable.");
  const response = await withScannerTimeout(env.AI.websearch({
    gatewayId: "default", query: query.slice(0, 1024), provider: "exa", limit: 10,
  }), 14_000, "Cloudflare Web Search");
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error?.message || `Cloudflare search HTTP ${response.status}`);
  return { entries: (Array.isArray(payload?.items) ? payload.items : [])
    .filter((x) => typeof x?.url === "string")
    .map((x) => ({ title: x.title || "", url: x.url, snippet: x.description || "" })), summary: "" };
}

function scannerMeta(html, key) {
  for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
    const name = tag.match(/(?:property|name)=["']([^"']+)["']/i)?.[1];
    const value = tag.match(/content=["']([^"']+)["']/i)?.[1];
    if (name?.toLowerCase() === key.toLowerCase() && value) return stripHtml(value);
  }
  return "";
}

function officialMonumentPathSegments(path) {
  const segments = String(path || "").toLowerCase().split("/").filter(Boolean);
  return ["ar", "en"].includes(segments[0]) ? segments.slice(1) : segments;
}

function scannerSpecificCataloguePage(url) {
  const host = url.hostname.toLowerCase();
  const path = url.pathname.toLowerCase().replace(/\/+$/, "");
  if (/(?:^|\/)(?:faqs?|terms(?:-and-conditions)?|privacy(?:-policy)?|historical-periods|events|children|about|news)(?:\/|$)/.test(path)) {
    return false;
  }
  if (host === "egymonuments.gov.eg" || host.endsWith(".egymonuments.gov.eg")) {
    const segments = officialMonumentPathSegments(path);
    return segments.length >= 2 &&
      ["monuments", "archaeological-sites", "collections", "museums"].includes(segments[0]);
  }
  return (
    (host.endsWith("metmuseum.org") && /\/art\/collection\/search\/\d+/.test(path)) ||
    (host.endsWith("clevelandart.org") && /\/art\/\d/.test(path)) ||
    (host === "artic.edu" && /\/artwork\/\d+/.test(path)) ||
    (host.endsWith("britishmuseum.org") && /\/collection\/object\/\d+/.test(path)) ||
    (host.endsWith("si.edu") && /\/object\//.test(path)) ||
    (host.endsWith("penn.museum") && /\/collections\/object\//.test(path)) ||
    (host.endsWith("brooklynmuseum.org") && /\/opencollection\/objects\//.test(path)) ||
    (host.endsWith("mfa.org") && /\/objects\/\d+/.test(path)) ||
    (host.endsWith("louvre.fr") && /\/oeuvres\//.test(path)) ||
    (host.endsWith("europeana.eu") && /\/item\//.test(path))
  );
}

function extractOfficialMuseumLocation(text) {
  const value = String(text || "");
  const knownMuseums = [
    [/\bMummification Museum\b|متحف التحنيط/i, "Mummification Museum"],
    [/\bLuxor Museum\b|متحف الأقصر/i, "Luxor Museum"],
    [/\bEgyptian Museum in Cairo\b|\bEgyptian Museum\b|المتحف المصري(?: بالتحرير)?/i, "Egyptian Museum, Cairo"],
    [/\bNational Museum of Egyptian Civilization\b|متحف الحضارة/i, "National Museum of Egyptian Civilization, Cairo"],
    [/\bNubia Museum\b|متحف النوبة/i, "Nubia Museum, Aswan"],
    [/\bGreco-Roman Museum\b|متحف الآثار اليوناني الروماني/i, "Greco-Roman Museum, Alexandria"],
    [/\bCoptic Museum\b|المتحف القبطي/i, "Coptic Museum, Cairo"],
  ];
  return knownMuseums.find(([pattern]) => pattern.test(value))?.[1] || "";
}

function scannerInstitutionalSourceUrlAllowed(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && TRUSTED_SOURCE_DOMAINS.some((domain) =>
      url.hostname === domain || url.hostname.endsWith("." + domain),
    );
  } catch {
    return false;
  }
}

async function readGroundedScannerSource(entry, observation) {
  let url;
  try { url = new URL(entry.url); } catch { return null; }
  if (!scannerInstitutionalSourceUrlAllowed(url.href)) return null;
  const specificCataloguePage = scannerSpecificCataloguePage(url);
  if (!specificCataloguePage && !scannerSourceSupportsCandidate({
    title: String(entry.title || ""),
    url: url.href,
    snippet: String(entry.snippet || ""),
    trusted: true,
  }, observation)) return null;

  try {
    const response = await fetch(url.href, {
      headers: { accept: "text/html,application/xhtml+xml", "user-agent": "ATHARA-Heritage-Guide/1.0" },
      redirect: "follow",
      signal: AbortSignal.timeout(6_000),
    });
    const finalUrl = new URL(response.url || url.href);
    if (!response.ok || !scannerInstitutionalSourceUrlAllowed(finalUrl.href)) return null;
    const contentType = response.headers.get("content-type") || "";
    if (!/text\/html|application\/xhtml\+xml/i.test(contentType)) return null;

    const html = await readLimitedHtml(response, 600_000);
    const title = stripHtml(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "") || String(entry.title || finalUrl.hostname);
    const main = html.match(/<main\b[\s\S]*?<\/main>/i)?.[0] ||
      html.match(/<article\b[\s\S]*?<\/article>/i)?.[0] || html;
    const snippet = stripHtml(main.replace(/<(script|style|noscript|svg|nav|header|footer|form)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]*>/g, " ")).slice(0, 6000);

    // A result title/snippet alone is not verified evidence. Require readable
    // content from the destination institution itself before accepting it.
    if (snippet.trim().length < 120) return null;
    const source = {
      title,
      url: finalUrl.href,
      snippet,
      source: finalUrl.hostname,
      trusted: true,
    };
    const stillSpecificCataloguePage = scannerSpecificCataloguePage(finalUrl);
    if (!scannerSourceSupportsCandidate(source, observation) && !stillSpecificCataloguePage) return null;

    const imageRef = scannerMeta(html, "og:image") || scannerMeta(html, "twitter:image");
    let candidate = null;
    if (imageRef) {
      const imageUrl = new URL(imageRef, finalUrl.href);
      const permittedImageHost = SCANNER_IMAGE_HOSTS.has(imageUrl.hostname) || imageUrl.hostname === finalUrl.hostname;
      if (imageUrl.protocol === "https:" && permittedImageHost) {
        const museumLocation = finalUrl.hostname.endsWith("egymonuments.gov.eg")
          ? extractOfficialMuseumLocation(snippet)
          : "";
        candidate = makeScannerCandidate({
          name: title,
          museum: museumLocation,
          currentLocation: museumLocation,
          url: finalUrl.href,
          imageUrl: imageUrl.href,
          source: finalUrl.hostname,
          sourceText: snippet,
        });
      }
    }
    return { source, candidate };
  } catch (error) {
    console.warn("[Image scanner] Could not read institutional page:", url.hostname,
      String(error?.message || error).slice(0, 120));
    return null;
  }
}

async function searchArtifactGroundedSources(env, observation, language = "en") {
  const query = scannerGroundedResearchQuery(observation, language);
  const providers = [];
  const geminiKey = typeof env.SCANNER_GEMINI_API_KEY === "string" ? env.SCANNER_GEMINI_API_KEY.trim() : "";
  const groqKey = typeof env.SCANNER_GROQ_API_KEY === "string" ? env.SCANNER_GROQ_API_KEY.trim() : "";

  // Strict per-scanner search order: Cloudflare → Gemini → Groq.
  if (typeof env.AI?.websearch === "function") {
    providers.push({ name: "Cloudflare Web Search", run: () => searchWithCloudflareWebSearch(env, query) });
  }
  if (geminiKey) {
    providers.push({ name: "Gemini Google Search", run: () =>
      searchWithGeminiGrounding(query, geminiKey, configuredGeminiVisionModel(env)) });
  }
  if (groqKey) {
    providers.push({ name: "Groq browser search", run: () =>
      searchWithGroqBrowser(query, groqKey, env.SCANNER_GROQ_WEB_SEARCH_MODEL || "openai/gpt-oss-20b") });
  }

  let failedSources = 0;
  const attempted = [];
  for (const provider of providers) {
    let result;
    try {
      result = await provider.run();
    } catch (error) {
      failedSources++;
      attempted.push({ provider: provider.name, status: "failed" });
      console.warn("[Image scanner] Search provider failed; moving to next:", provider.name,
        String(error?.message || error).slice(0, 160));
      continue;
    }

    const entries = (result.entries || [])
      .filter((entry) => scannerInstitutionalSourceUrlAllowed(entry.url))
      .slice(0, 8);
    const pageResults = await Promise.all(entries.map(async (entry) => {
      try {
        return await readGroundedScannerSource(entry, observation);
      } catch (error) {
        console.warn("[Image scanner] Institutional page validation failed:", provider.name,
          String(error?.message || error).slice(0, 120));
        return null;
      }
    }));
    const collected = pageResults.filter(Boolean);
    if (!collected.length) {
      failedSources++;
      attempted.push({ provider: provider.name, status: "no_verified_pages" });
      console.warn("[Image scanner] Search returned no readable trusted institutional pages; moving to next:", provider.name);
      continue;
    }

    const unique = [...new Map(collected.map((entry) => [entry.source.url, entry])).values()];
    unique.sort((left, right) => {
      const leftPriority = SOURCE_PRIORITY.findIndex((domain) => new URL(left.source.url).hostname.endsWith(domain));
      const rightPriority = SOURCE_PRIORITY.findIndex((domain) => new URL(right.source.url).hostname.endsWith(domain));
      return (leftPriority < 0 ? 999 : leftPriority) - (rightPriority < 0 ? 999 : rightPriority) ||
        Number(Boolean(right.candidate)) - Number(Boolean(left.candidate));
    });
    attempted.push({ provider: provider.name, status: "verified_pages", count: unique.length });
    return {
      sources: unique.map((entry) => ({ ...entry.source, searchProvider: provider.name })).slice(0, 8),
      candidates: unique.flatMap((entry) => entry.candidate ? [entry.candidate] : []).slice(0, 12),
      availableSources: 1,
      failedSources,
      provider: provider.name,
      attempts: attempted,
    };
  }

  return {
    sources: [],
    candidates: [],
    availableSources: 0,
    failedSources,
    provider: "",
    attempts: attempted,
  };
}

async function downloadScannerCandidateImages(candidates) {
  const downloads = await Promise.all(candidates.slice(0, 5).map(async (candidate) => {
    try {
      const response = await fetch(candidate.imageUrl, {
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) throw new Error(`Image returned HTTP ${response.status}`);
      const resolvedUrl = new URL(response.url || candidate.imageUrl);
      const contentType = response.headers.get("content-type") || "";
      if (
        resolvedUrl.protocol !== "https:" ||
        !SCANNER_IMAGE_HOSTS.has(resolvedUrl.hostname) ||
        !/^image\/(jpeg|png|webp)(?:;|$)/i.test(contentType)
      ) {
        throw new Error("Candidate image redirected to an unsupported host or format.");
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (!bytes.length || bytes.length > 900_000) {
        throw new Error("Candidate image is empty or exceeds the size limit.");
      }
      return { ...candidate, imageBytes: bytes };
    } catch (error) {
      console.error(`[Image scanner] Candidate image download failed (${candidate.source}): ${String(error?.message || error).slice(0, 180)}`);
      return null;
    }
  }));
  return downloads
    .filter((candidate) => candidate !== null)
    .map((candidate, index) => ({ id: `C${index + 1}`, ...candidate }));
}

function cosineSimilarity(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length || !left.length) return -1;
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;
  for (let index = 0; index < left.length; index += 1) {
    const a = Number(left[index]);
    const b = Number(right[index]);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return -1;
    dot += a * b;
    leftNorm += a * a;
    rightNorm += b * b;
  }
  return leftNorm > 0 && rightNorm > 0 ? dot / (Math.sqrt(leftNorm) * Math.sqrt(rightNorm)) : -1;
}

async function rankScannerCandidateImagesWithEmbeddings(ai, imageBytes, candidates) {
  const inputImages = isImageBytesCollection(imageBytes) ? imageBytes : [imageBytes];
  const selected = candidates.filter((candidate) => candidate?.imageBytes?.length).slice(0, 5);
  if (!ai || typeof ai.run !== "function" || !selected.length) {
    return { ranked: [], model: "", available: false };
  }
  const toImageUri = (bytes) => `data:${detectImageMimeType(bytes)};base64,${bytesToBase64(bytes)}`;
  const imageMessages = [
    ...inputImages,
    ...selected.map((candidate) => candidate.imageBytes),
  ].map((bytes) => [{
    role: "user",
    content: [{
      type: "image_url",
      image_url: { url: toImageUri(bytes) },
    }],
  }]);
  const response = await withScannerTimeout(
    ai.run("@cf/google/embeddinggemma-2", {
      messages: imageMessages,
      dimensions: 512,
    }),
    7_000,
    "Cloudflare EmbeddingGemma 2",
  );
  const vectors = Array.isArray(response?.data)
    ? response.data.map((entry) => entry?.embedding)
    : [];
  if (vectors.length !== selected.length + inputImages.length ||
      vectors.slice(0, inputImages.length).some((vector) => !Array.isArray(vector))) {
    throw new Error("EmbeddingGemma returned an incomplete image-vector batch.");
  }
  const ranked = selected.map((candidate, index) => ({
    ...candidate,
    similarity: Math.max(...inputImages.map((_, imageIndex) =>
      cosineSimilarity(vectors[imageIndex], vectors[inputImages.length + index]),
    )),
  }))
    .filter((candidate) => Number.isFinite(candidate.similarity) && candidate.similarity >= -1)
    .sort((left, right) => right.similarity - left.similarity);
  return { ranked, model: "@cf/google/embeddinggemma-2", available: true };
}

function formatArtifactCatalogStory(candidate, language = "ar") {
  const isArabic = language === "ar";
  const lines = [
    candidate.name ? (isArabic ? `اسم القطعة: ${candidate.name}` : `Object: ${candidate.name}`) : "",
    candidate.museum ? (isArabic ? `المتحف/المجموعة: ${candidate.museum}` : `Museum/collection: ${candidate.museum}`) : "",
    candidate.currentLocation ? (isArabic ? `مكان العرض حسب سجل المتحف: ${candidate.currentLocation}` : `Recorded display location: ${candidate.currentLocation}`) : "",
    candidate.findSpot ? (isArabic ? `مكان العثور أو الاكتشاف: ${candidate.findSpot}` : `Findspot: ${candidate.findSpot}`) : "",
    candidate.period ? (isArabic ? `التاريخ أو الفترة المسجلة: ${candidate.period}` : `Recorded date/period: ${candidate.period}`) : "",
    candidate.material ? (isArabic ? `الخامة/التقنية: ${candidate.material}` : `Material/technique: ${candidate.material}`) : "",
    candidate.didYouKnow ? (isArabic ? `عن القطعة: ${candidate.didYouKnow}` : `About the object: ${candidate.didYouKnow}`) : "",
    candidate.provenance ? (isArabic ? `سجل الملكية: ${candidate.provenance}` : `Provenance: ${candidate.provenance}`) : "",
    candidate.sourceText ? (isArabic ? `تفاصيل بطاقة المتحف: ${candidate.sourceText}` : `Museum catalogue record: ${candidate.sourceText}`) : "",
  ].filter(Boolean);
  return lines.join("\n\n");
}

async function searchMuseumImagesWithoutVision(env, imageBytes, language, visionAttempts) {
  const imageSearch = await searchClevelandByImage(imageBytes);
  if (!imageSearch.available || !imageSearch.candidates.length) return null;

  // The endpoint searches the whole Cleveland collection. Keep only records whose
  // own catalogue metadata identifies an Egyptian/Nubian/ancient Egyptian context.
  const egyptianCandidates = imageSearch.candidates.filter((candidate) => {
    const recordText = [
      candidate.name,
      candidate.sourceText,
      candidate.period,
      candidate.material,
    ].filter(Boolean).join(" ");
    return /ancient egypt|egyptian|egypt|pharaoh|pharaonic|thebes|nubia|ancient near east|مصر|مصري|فرعوني|طيبة|النوبة|بطلمي|بطلمية/i.test(recordText);
  }).slice(0, 5);
  if (!egyptianCandidates.length) return null;

  const quotaExhausted = visionAttempts.some((attempt) =>
    safeVisionFailureCategory(attempt.reason) === "daily_quota_exhausted",
  );
  let embeddingResult = { ranked: [], model: "", available: false };
  let embeddingFailureCategory = "";
  const candidateImages = await downloadScannerCandidateImages(egyptianCandidates);
  // EmbeddingGemma 2 is a separate image-embedding stage, not a caption model.
  // Do not call it after Workers AI has reported an account-wide daily quota stop.
  if (!quotaExhausted && candidateImages.length && typeof env.AI?.run === "function") {
    try {
      embeddingResult = await rankScannerCandidateImagesWithEmbeddings(
        env.AI,
        imageBytes,
        candidateImages,
      );
    } catch (error) {
      embeddingFailureCategory = safeVisionFailureCategory(error?.message || error);
      console.warn("[Image scanner] Quota-safe EmbeddingGemma ranking unavailable:", String(error?.message || error).slice(0, 180));
    }
  }

  const rankedCandidates = embeddingResult.ranked.length
    ? embeddingResult.ranked
    : egyptianCandidates;
  const selected = rankedCandidates.slice(0, 5).map((candidate) => ({
    name: candidate.name,
    museum: candidate.museum,
    objectNumber: candidate.objectNumber,
    url: candidate.url,
    source: candidate.source,
    description: candidate.sourceText || "",
    currentLocation: candidate.currentLocation || "",
    findSpot: candidate.findSpot || "",
    period: candidate.period || "",
    material: candidate.material || "",
    provenance: candidate.provenance || "",
    similarity: Number.isFinite(candidate.similarity)
      ? Math.round(candidate.similarity * 1000) / 1000
      : null,
  }));
  const sources = selected.map((candidate) => ({
    title: candidate.name,
    url: candidate.url,
    snippet: candidate.description,
    source: candidate.source || candidate.museum,
    trusted: true,
  }));
  const candidateDetails = rankedCandidates.slice(0, 3).map((candidate, index) => {
    const record = formatArtifactCatalogStory(candidate, language);
    const similarity = Number.isFinite(candidate.similarity)
      ? (language === "ar" ? `درجة تشابه الصور: ${Math.round(candidate.similarity * 1000) / 1000}` : `Image similarity: ${Math.round(candidate.similarity * 1000) / 1000}`)
      : "";
    return [`${index + 1}. ${candidate.name}`, record, similarity].filter(Boolean).join("\n");
  });
  const analysis = language === "ar"
    ? [
        "محركات وصف الصور لم تُكمل التحليل، لكن الماسح شغّل البحث العكسي المجاني في صور وسجلات متحف كليفلاند للفنون.",
        "دي أقرب سجلات مصرية ظهرت في مجموعة المتحف، وليست تأكيدًا أن القطعة المرفوعة هي نفسها. لم يتم اعتماد هوية أو موقع نهائي من غير مطابقة موثوقة.",
        ...candidateDetails,
      ].join("\n\n")
    : [
        "The image-description providers did not complete, but the scanner ran the free Cleveland Museum of Art image-similarity search.",
        "These are the nearest Egyptian-related catalogue records in that collection, not confirmation that the uploaded object is the same object. No final identity or location is claimed without a verified match.",
        ...candidateDetails,
      ].join("\n\n");

  return json({
    ok: true,
    analysis,
    sources,
    trustedSourcesAvailable: true,
    wikipediaAvailable: null,
    resultType: "unverified",
    identificationStatus: "unverified",
    reverseImageSearchStatus: "no_match",
    confidence: "low",
    confidenceByField: { identity: "low", place: "low", period: "low" },
    candidates: selected,
    visualMatchMethod: embeddingResult.available
      ? "Cleveland Open Access image similarity + Cloudflare EmbeddingGemma 2 ranking; unverified candidates"
      : "Cleveland Open Access image similarity; unverified candidates",
    model: embeddingResult.available
      ? "Cleveland Museum of Art + Cloudflare EmbeddingGemma 2"
      : "Cleveland Museum of Art Open Access image similarity",
    imageRetrievalDiagnostics: {
      provider: "Cleveland Museum of Art Open Access API",
      imageSimilarityAvailable: true,
      candidatesReturned: selected.length,
      embeddingModel: embeddingResult.model || null,
      embeddingAvailable: embeddingResult.available,
      embeddingSkippedReason: quotaExhausted ? "cloudflare_daily_quota_exhausted" : "",
      embeddingFailureCategory,
    },
    visionDiagnostics: {
      provider: "No vision description model completed",
      providerOrder: resolveVisionProviderOrder(env),
      fallbackOrder: resolveVisionProviderOrder(env).slice(1),
      enginesCompleted: 0,
      failedAttempts: visionAttempts.map((attempt) => ({
        engine: attempt.model,
        category: safeVisionFailureCategory(attempt.reason),
      })),
    },
  });
}

async function compareImageCandidatesWithGroq(imageBytes, candidates, apiKey, model, threshold) {
  const inputImages = isImageBytesCollection(imageBytes) ? imageBytes : [imageBytes];
  const selected = candidates.slice(0, 6);
  if (!apiKey || !selected.length ||
      inputImages.some((bytes) => !isByteSequence(bytes) || bytes.length > 2_000_000)) {
    return { ranked: [], match: null };
  }

  const content = [
    {
      type: "text",
      text: `قارن كل صورة من صور الزائر بكل صورة مرجعية تليها. استخدم التشابه البصري الفعلي فقط، ولا تعتمد على أسماء المرشحين أو معرفتك التاريخية. أعد JSON فقط بالشكل {"rankedMatches":[{"candidateId":"C1","similarity":0.0,"visualEvidence":["علامة مرئية مميزة أولى","علامة مرئية مميزة ثانية"]}]}. similarity تقدير بصري من 0 إلى 1؛ لا تمنح ${threshold} أو أعلى إلا عند تطابق علامتين واضحتين على الأقل. لا تعتبر كون الصورتين لآثار مصرية تطابقًا.`,
    },
    ...inputImages.flatMap((bytes, index) => [
      { type: "text", text: `صورة الزائر ${index + 1}:` },
      { type: "image_url", image_url: { url: `data:${detectImageMimeType(bytes)};base64,${bytesToBase64(bytes)}` } },
    ]),
  ];
  for (const [index, candidate] of selected.entries()) {
    const candidateId = candidate.id || candidate.label || `C${index + 1}`;
    const candidateName = candidate.name || candidate.item?.title || "مرشح";
    content.push({ type: "text", text: `الصورة المرجعية ${candidateId}: ${candidateName}` });
    content.push({
      type: "image_url",
      image_url: { url: `data:${detectImageMimeType(candidate.imageBytes)};base64,${bytesToBase64(candidate.imageBytes)}` },
    });
  }

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: 700,
      response_format: { type: "json_object" },
      messages: [{ role: "user", content }],
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error?.message || `Groq image comparison returned HTTP ${response.status}`);
  const raw = payload?.choices?.[0]?.message?.content || "";
  const jsonText = String(raw).match(/\{[\s\S]*\}/)?.[0];
  if (!jsonText) throw new Error("Groq image comparison returned invalid JSON.");
  let parsed;
  try { parsed = JSON.parse(jsonText); }
  catch { throw new Error("Groq image comparison returned invalid JSON."); }

  const ranked = (Array.isArray(parsed.rankedMatches) ? parsed.rankedMatches : [])
    .map((entry) => {
      const candidate = selected.find((item, index) =>
        (item.id || item.label || `C${index + 1}`) === entry?.candidateId,
      );
      return {
        candidate,
        similarity: Number(entry?.similarity),
        visualEvidence: Array.isArray(entry?.visualEvidence)
          ? entry.visualEvidence.filter((item) => typeof item === "string" && item.trim()).slice(0, 3)
          : [],
      };
    })
    .filter((entry) => entry.candidate && Number.isFinite(entry.similarity) && entry.similarity >= 0 && entry.similarity <= 1)
    .sort((left, right) => right.similarity - left.similarity);
  const best = ranked[0];
  return {
    ranked: ranked.map(({ candidate, similarity }) => ({
      name: candidate.name || candidate.item?.title || "",
      museum: candidate.museum || candidate.item?.museum || candidate.item?.sourceTitle || "",
      objectNumber: candidate.objectNumber || candidate.item?.objectNumber || candidate.item?.id || "",
      url: candidate.url || candidate.item?.sourceUrl || "",
      similarity: Math.round(similarity * 1000) / 1000,
    })),
    match: best && best.similarity >= threshold && best.visualEvidence.length >= 2
      ? { candidate: best.candidate, similarity: best.similarity }
      : null,
  };
}

async function compareOpenScannerCandidatesWithGroq(imageBytes, candidates, apiKey, model, threshold) {
  return compareImageCandidatesWithGroq(imageBytes, candidates, apiKey, model, threshold);
}

async function compareOpenScannerCandidatesWithWorkersAI(ai, imageBytes, candidates, threshold) {
  const inputImages = isImageBytesCollection(imageBytes) ? imageBytes : [imageBytes];
  const selected = candidates.filter((candidate) => candidate?.imageBytes?.length).slice(0, 5);
  if (!ai || typeof ai.run !== "function" || !selected.length ||
      inputImages.some((bytes) => !isByteSequence(bytes) || bytes.length > 2_000_000)) {
    return { ranked: [], match: null };
  }
  const imageUrl = (bytes) => `data:${detectImageMimeType(bytes)};base64,${bytesToBase64(bytes)}`;
  const content = [
    {
      type: "text",
      text: `قارن صورة الزائر الأولى بكل صورة مرجعية بعدها. اعتمد على تطابق التفاصيل المرئية الفعلية، وليس اسم المرشح أو كون الصورتين مصريتين. أعد JSON فقط: {"rankedMatches":[{"candidateId":"C1","similarity":0.0,"visualEvidence":["تفصيل مميز أول","تفصيل مميز ثان"]}]}. similarity تقدير بصري من 0 إلى 1 وليس قياسًا رياضيًا؛ لا تمنح ${threshold} أو أعلى إلا عند تطابق علامتين بصريتين مميزتين على الأقل. إذا لم يوجد تطابق أعد rankedMatches فارغة.`,
    },
    ...inputImages.map((bytes) => ({
      type: "image_url",
      image_url: { url: imageUrl(bytes) },
    })),
  ];
  for (const [index, candidate] of selected.entries()) {
    content.push({ type: "text", text: `الصورة المرجعية C${index + 1}: ${candidate.name}` });
    content.push({ type: "image_url", image_url: { url: imageUrl(candidate.imageBytes) } });
  }
  const response = await withScannerTimeout(ai.run(FALLBACK_VISION_MODEL, {
    messages: [
      { role: "system", content: "أنت مدقق مطابقة صور متحفية. لا تخمّن الهوية من الوصف النصي." },
      { role: "user", content },
    ],
    temperature: 0,
    max_tokens: 700,
    stream: false,
  }), VISION_PROVIDER_TIMEOUT_MS.gemini, "Cloudflare Workers AI museum-image comparison");
  const raw = extractText(response);
  const jsonText = String(raw || "").match(/\{[\s\S]*\}/)?.[0];
  if (!jsonText) throw new Error("Cloudflare Workers AI image comparison returned invalid JSON.");
  let parsed;
  try { parsed = JSON.parse(jsonText); }
  catch { throw new Error("Cloudflare Workers AI image comparison returned invalid JSON."); }
  const ranked = (Array.isArray(parsed.rankedMatches) ? parsed.rankedMatches : [])
    .map((entry, index) => {
      const candidate = selected.find((item, itemIndex) => `C${itemIndex + 1}` === entry?.candidateId);
      return {
        candidate,
        similarity: Number(entry?.similarity),
        visualEvidence: Array.isArray(entry?.visualEvidence)
          ? entry.visualEvidence.filter((item) => typeof item === "string" && item.trim()).slice(0, 3)
          : [],
      };
    })
    .filter((entry) => entry.candidate && Number.isFinite(entry.similarity) &&
      entry.similarity >= 0 && entry.similarity <= 1)
    .sort((left, right) => right.similarity - left.similarity);
  const best = ranked[0];
  return {
    ranked: ranked.map(({ candidate, similarity }) => ({
      name: candidate.name,
      museum: candidate.museum,
      objectNumber: candidate.objectNumber,
      url: candidate.url,
      similarity: Math.round(similarity * 1000) / 1000,
    })),
    match: best && best.similarity >= threshold && best.visualEvidence.length >= 2
      ? { candidate: best.candidate, similarity: best.similarity }
      : null,
  };
}

async function compareOfficialCatalogPhotosWithGroq(imageBytes, candidates, apiKey, model, threshold) {
  const result = await compareImageCandidatesWithGroq(imageBytes, candidates, apiKey, model, threshold);
  return result.match
    ? {
        item: result.match.candidate.item,
        url: result.match.candidate.item.sourceUrl,
        engine: "Groq Qwen Vision official catalog comparison",
        similarity: result.match.similarity,
      }
    : null;
}

async function compareImageCandidatesWithOpenRouterOnce(imageBytes, candidates, apiKey, model, threshold) {
  const inputImages = isImageBytesCollection(imageBytes) ? imageBytes : [imageBytes];
  const selected = candidates.slice(0, 6);
  if (!apiKey || !selected.length ||
      inputImages.some((bytes) => !isByteSequence(bytes) || bytes.length > 2_000_000)) {
    return { ranked: [], match: null };
  }
  const content = [
    {
      type: "text",
      text: `قارن كل صورة من صور الزائر بالصور المرجعية التالية. لا تعتمد على اسم المرشح أو معلوماتك التاريخية؛ اعتمد على التطابق البصري الفعلي فقط. أعد JSON فقط بالشكل {"rankedMatches":[{"candidateId":"R1","similarity":0.0,"visualEvidence":["علامة بصرية مميزة أولى","علامة بصرية مميزة ثانية"]}]}. لا تمنح 0.80 أو أعلى إلا عند تطابق علامتين بصريتين مميزتين على الأقل؛ تشابه كون الصورتين أثريتين لا يكفي. إذا لم تتطابق الصور أعد rankedMatches فارغة.`,
    },
    ...inputImages.flatMap((bytes, index) => [
      { type: "text", text: `صورة الزائر ${index + 1}:` },
      {
        type: "image_url",
        image_url: { url: `data:${detectImageMimeType(bytes)};base64,${bytesToBase64(bytes)}` },
      },
    ]),
  ];
  for (const [index, candidate] of selected.entries()) {
    const candidateId = candidate.id || candidate.label || `R${index + 1}`;
    content.push({ type: "text", text: `الصورة المرجعية ${candidateId}: ${candidate.name || candidate.item?.title || "سجل أثري"}` });
    content.push({
      type: "image_url",
      image_url: { url: `data:${detectImageMimeType(candidate.imageBytes)};base64,${bytesToBase64(candidate.imageBytes)}` },
    });
  }
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`,
      "http-referer": "https://ektaberha500-current.sssoli5005.workers.dev",
      "x-title": "ATHARA Egyptian Heritage Scanner",
    },
    body: JSON.stringify({
      model,
      reasoning: { enabled: false },
      temperature: 0,
      max_tokens: 800,
      response_format: { type: "json_object" },
      messages: [{ role: "user", content }],
    }),
    signal: AbortSignal.timeout(12_000),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = payload?.error?.message || payload?.error?.metadata?.raw ||
      (payload?.error ? JSON.stringify(payload.error) : "");
    throw new Error(String(detail || `OpenRouter image comparison returned HTTP ${response.status}`).slice(0, 180));
  }
  const raw = payload?.choices?.[0]?.message?.content || "";
  const jsonText = String(raw).match(/\{[\s\S]*\}/)?.[0];
  if (!jsonText) throw new Error("OpenRouter image comparison returned invalid JSON.");
  let parsed;
  try { parsed = JSON.parse(jsonText); }
  catch { throw new Error("OpenRouter image comparison returned invalid JSON."); }
  const ranked = (Array.isArray(parsed.rankedMatches) ? parsed.rankedMatches : [])
    .map((entry, index) => {
      const candidate = selected.find((item, itemIndex) =>
        (item.id || item.label || `R${itemIndex + 1}`) === entry?.candidateId,
      );
      return {
        candidate,
        similarity: Number(entry?.similarity),
        visualEvidence: Array.isArray(entry?.visualEvidence)
          ? entry.visualEvidence.filter((item) => typeof item === "string" && item.trim()).slice(0, 3)
          : [],
      };
    })
    .filter((entry) => entry.candidate && Number.isFinite(entry.similarity) &&
      entry.similarity >= 0 && entry.similarity <= 1)
    .sort((left, right) => right.similarity - left.similarity);
  const best = ranked[0];
  return {
    ranked: ranked.map(({ candidate, similarity }) => ({
      name: candidate.name || candidate.item?.title || "",
      url: candidate.url || candidate.item?.sourceUrl || "",
      similarity: Math.round(similarity * 1000) / 1000,
    })),
    match: best && best.similarity >= threshold && best.visualEvidence.length >= 2
      ? { candidate: best.candidate, similarity: best.similarity }
      : null,
  };
}

async function compareImageCandidatesWithOpenRouter(imageBytes, candidates, apiKey, model, threshold) {
  const models = [...new Set([
    model,
    ...OPENROUTER_VISION_MODELS.filter((candidate) => candidate !== model).slice(0, 2),
  ].filter(Boolean))];
  const ranked = [];
  let lastError = null;
  for (const candidateModel of models) {
    try {
      const result = await compareImageCandidatesWithOpenRouterOnce(
        imageBytes, candidates, apiKey, candidateModel, threshold,
      );
      if (result?.match) return result;
      if (Array.isArray(result?.ranked)) ranked.push(...result.ranked);
    } catch (error) {
      lastError = error;
    }
  }
  if (ranked.length) {
    return {
      ranked: [...new Map(ranked.map((candidate) => [candidate.url + "|" + candidate.name, candidate])).values()]
        .sort((left, right) => (right.similarity || 0) - (left.similarity || 0))
        .slice(0, 6),
      match: null,
    };
  }
  if (lastError) throw lastError;
  return { ranked: [], match: null };
}

async function compareOfficialCatalogPhotosWithOpenRouter(imageBytes, candidates, apiKey, model, threshold) {
  const result = await compareImageCandidatesWithOpenRouter(imageBytes, candidates, apiKey, model, threshold);
  return result.match
    ? {
        item: result.match.candidate.item,
        url: result.match.candidate.item.sourceUrl,
        engine: "OpenRouter multimodal official catalog comparison",
        similarity: result.match.similarity,
      }
    : null;
}

async function compareOpenScannerCandidates(imageBytes, candidates, apiKey, model, threshold) {
  const inputImages = isImageBytesCollection(imageBytes) ? imageBytes : [imageBytes];
  if (!apiKey || !candidates.length ||
      inputImages.some((bytes) => !isByteSequence(bytes) || bytes.length > 2_000_000)) {
    return { ranked: [], match: null };
  }
  const parts = [{
    text: `قارن كل صورة من صور المستخدم بالصورة المرجعية المرفقة لكل مرشح. لا تستخدم معرفة الأسماء أو التاريخ. أعد JSON فقط بالشكل {"rankedMatches":[{"candidateId":"C1","similarity":0.0,"visualEvidence":["تفصيل مرئي مميز"]}]}. similarity تقدير بصري من 0 إلى 1 وليس CLIP أو قياسًا رياضيًا؛ امنح 0.8 أو أعلى فقط عند تطابق واضح لعلامتين بصريتين مميزتين على الأقل، لا للتشابه العام. أدرج أفضل ثلاثة مرشحين فقط ولا تختلق أدلة.`,
  }, ...inputImages.flatMap((bytes, index) => [
    { text: `صورة المستخدم ${index + 1}:` },
    { inlineData: { mimeType: detectImageMimeType(bytes), data: bytesToBase64(bytes) } },
  ])];
  for (const candidate of candidates) {
    parts.push({ text: `الصورة المرجعية ${candidate.id}: ${candidate.name}` });
    parts.push({
      inlineData: {
        mimeType: detectImageMimeType(candidate.imageBytes),
        data: bytesToBase64(candidate.imageBytes),
      },
    });
  }
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.1, maxOutputTokens: 700 },
      }),
      signal: AbortSignal.timeout(10_000),
    },
  );
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error?.message || `Gemini candidate comparison returned HTTP ${response.status}`);
  const text = payload?.candidates?.[0]?.content?.parts?.map((part) => part?.text || "").join("") || "";
  const jsonText = text.match(/\{[\s\S]*\}/)?.[0];
  if (!jsonText) throw new Error("Gemini candidate comparison returned invalid JSON.");
  let result;
  try {
    result = JSON.parse(jsonText);
  } catch {
    throw new Error("Gemini candidate comparison returned invalid JSON.");
  }
  const ranked = (Array.isArray(result.rankedMatches) ? result.rankedMatches : [])
    .map((entry) => ({
      candidate: candidates.find((candidate) => candidate.id === entry?.candidateId),
      similarity: Number(entry?.similarity),
      visualEvidence: Array.isArray(entry?.visualEvidence)
        ? entry.visualEvidence.filter((item) => typeof item === "string" && item.trim()).slice(0, 3)
        : [],
    }))
    .filter((entry) => entry.candidate && Number.isFinite(entry.similarity) && entry.similarity >= 0 && entry.similarity <= 1)
    .sort((left, right) => right.similarity - left.similarity)
    .slice(0, 3);
  const best = ranked[0];
  return {
    ranked: ranked.map(({ candidate, similarity }) => ({
      name: candidate.name,
      museum: candidate.museum,
      objectNumber: candidate.objectNumber,
      url: candidate.url,
      similarity: Math.round(similarity * 1000) / 1000,
    })),
    match: best && best.similarity >= threshold && best.visualEvidence.length >= 2
      ? { candidate: best.candidate, similarity: best.similarity }
      : null,
  };
}

function confidenceLevel(value) {
  const confidence = String(value || "")
    .trim()
    .toLowerCase();
  const numericConfidence = Number(confidence.replace(/%$/u, ""));
  if (Number.isFinite(numericConfidence) && confidence !== "") {
    const normalizedConfidence = numericConfidence > 1 ? numericConfidence / 100 : numericConfidence;
    if (normalizedConfidence >= 0.8) return "high";
    if (normalizedConfidence >= 0.5) return "medium";
    return "low";
  }
  if (/^(high|عالي|مرتف|مرتفع|alta|hoch|élev|alto|высок|高)$/.test(confidence)) return "high";
  if (/^(medium|متوسط|mittel|moyen|media|中|средн)/.test(confidence)) return "medium";
  if (/^(low|منخفض|bajo|niedrig|faible|низк|低)$/.test(confidence)) return "low";
  return "unavailable";
}

function scanConfidence(observation, mode) {
  const confidence = observation?.confidenceByField;
  const keys =
    mode === "hieroglyphs"
      ? ["inscription", "translation", "place"]
      : ["identity", "place", "period"];
  return Object.fromEntries(
    keys.map((key) => {
      const level = confidenceLevel(confidence?.[key]);
      // Text-only search is not visual evidence that identifies a site.
      if (key === "place") return [key, observation.verifiedLocation ? "high" : "low"];
      return [key, level === "unavailable" ? "low" : level];
    }),
  );
}

function scanOutputLabels(language) {
  const labels = {
    ar: ["1. ما الذي نراه؟", "2. الموقع", "3. القصة والخلفية التاريخية", "4. أهم ما يميزها", "5. معلومات إضافية", "6. المصادر", "أقرب سمات مرئية؛ احتمالات للبحث والتطابق:", "العصر غير محسوم", "نوع القطعة غير محدد"],
    en: ["1. What are we seeing?", "2. Location", "3. Story and historical background", "4. What makes it special?", "5. Additional information", "6. Sources", "Closest visible features; candidates for visual matching:", "period unconfirmed", "object type unspecified"],
    fr: ["1. Que voyons-nous ?", "2. Lieu", "3. Histoire et contexte", "4. Ce qui la rend unique", "5. Informations complémentaires", "6. Sources", "Meilleure hypothèse visuelle à vérifier :", "période non confirmée", "type d’objet non précisé"],
    de: ["1. Was sehen wir?", "2. Standort", "3. Geschichte und Hintergrund", "4. Besonderheiten", "5. Zusatzinformationen", "6. Quellen", "Am besten gestützte visuelle Möglichkeit:", "Zeitraum nicht bestätigt", "Objektart nicht angegeben"],
    es: ["1. ¿Qué vemos?", "2. Ubicación", "3. Historia y contexto", "4. Qué la hace especial", "5. Información adicional", "6. Fuentes", "Hipótesis visual mejor respaldada:", "periodo sin confirmar", "tipo de objeto no especificado"],
    it: ["1. Cosa vediamo?", "2. Posizione", "3. Storia e contesto", "4. Cosa la rende speciale", "5. Informazioni aggiuntive", "6. Fonti", "Ipotesi visiva meglio supportata:", "periodo non confermato", "tipo di oggetto non specificato"],
    ru: ["1. Что изображено?", "2. Местоположение", "3. История и исторический контекст", "4. Чем это знаменито?", "5. Дополнительная информация", "6. Источники", "Наиболее обоснованная визуальная версия:", "период не подтвержден", "тип объекта не указан"],
    zh: ["1. 我们看到了什么？", "2. 位置", "3. 故事与历史背景", "4. 有何特色？", "5. 补充信息", "6. 来源", "最有依据的视觉候选：", "年代未确认", "未注明器物类型"],
    ja: ["1. 何が見えるでしょうか？", "2. 場所", "3. 歴史と背景", "4. 特徴", "5. 追加情報", "6. 出典", "画像から最も有力な候補：", "時代未確認", "種類未特定"],
  };
  return labels[language] || labels.en;
}

function scanProviderUnavailableMessage(language, attempts = []) {
  const quotaCategories = new Set(["daily_quota_exhausted", "rate_limited"]);
  const quotaExhausted = attempts.length > 0 &&
    attempts.every((attempt) => quotaCategories.has(safeVisionFailureCategory(attempt.reason)));
  const messages = quotaExhausted ? {
    ar: "وصلت الصورة، لكن حدود الاستخدام أو الحصص اليومية لمحركات تحليل الصور المتصلة خلصت حاليًا. لم يتم تحليل الصورة أو مطابقتها، ومش هخمن اسم القطعة. جرّبي بعد تجدد الحصص أو تفعيل حصة إضافية لأحد المحركات.",
    en: "The image was received, but the connected image-analysis providers have exhausted their current quotas or rate limits. The image was not analyzed or matched. Try again after the quotas reset or enable additional provider capacity.",
    fr: "L’image a été reçue, mais les quotas ou limites des moteurs d’analyse sont épuisés. Aucune analyse ni correspondance n’a été effectuée. Réessayez après le renouvellement des quotas.",
    de: "Das Bild wurde empfangen, aber die Kontingente oder Ratenlimits der Bildanalyseanbieter sind ausgeschöpft. Das Bild wurde nicht analysiert oder abgeglichen. Bitte versuchen Sie es nach Zurücksetzen der Kontingente erneut.",
    es: "La imagen se recibió, pero se agotaron las cuotas o límites de los proveedores de análisis. No se analizó ni se comparó la imagen. Inténtalo cuando se renueven las cuotas.",
    it: "L’immagine è stata ricevuta, ma le quote o i limiti dei provider di analisi sono esauriti. L’immagine non è stata analizzata né confrontata. Riprova quando le quote si saranno rinnovate.",
    ru: "Изображение получено, но квоты или ограничения провайдеров анализа исчерпаны. Изображение не было проанализировано или сопоставлено. Повторите попытку после обновления квот.",
    zh: "已收到图片，但图像分析服务的配额或速率限制已用尽。图片尚未分析或匹配。请在配额重置后重试。",
    ja: "画像は受信されましたが、画像分析プロバイダーの使用量上限またはレート制限に達しました。画像の分析や照合は行われていません。制限がリセットされた後に再試行してください。",
  } : {
    ar: "وصلت الصورة لكن تعذر تحليلها الآن. مش هخمن اسم القطعة أو قصتها من غير دليل. جرّب مرة تانية بعد شوية أو ارفع صورة أوضح.",
    en: "The image arrived, but could not be analyzed right now. I will not guess its identity or story without evidence. Try again shortly or upload a clearer image.",
    fr: "L’image a été reçue, mais ne peut pas être analysée pour le moment. Je ne devinerai pas son identité ni son histoire sans preuve. Réessayez bientôt ou envoyez une image plus nette.",
    de: "Das Bild wurde empfangen, kann momentan aber nicht analysiert werden. Ohne Belege rate ich weder Identität noch Geschichte. Bitte versuchen Sie es später erneut oder laden Sie ein klareres Bild hoch.",
    es: "La imagen se recibió, pero no se pudo analizar ahora. No adivinaré su identidad ni su historia sin pruebas. Inténtalo más tarde o sube una imagen más clara.",
    it: "L’immagine è stata ricevuta, ma al momento non può essere analizzata. Non indovinerò identità o storia senza prove. Riprova più tardi o carica un’immagine più chiara.",
    ru: "Изображение получено, но сейчас его не удалось проанализировать. Без подтверждений я не буду угадывать название или историю. Попробуйте позже или загрузите более четкое изображение.",
    zh: "已收到图片，但目前无法分析。没有证据时，我不会猜测名称或故事。请稍后重试或上传更清晰的图片。",
    ja: "画像を受信しましたが、現在分析できません。根拠なしに名前や物語を推測しません。しばらくしてから再試行するか、より鮮明な画像をアップロードしてください。",
  };
  return messages[language] || messages.en;
}

function visualCandidateLabel(language, confidence) {
  const highConfidence = confidenceLevel(confidence) === "high";
  const labels = {
    ar: highConfidence ? "الهوية الأرجح بصريًا: " : "أقرب احتمال تدعمه الصورة: ",
    en: highConfidence ? "Most likely visual identity: " : "Best-supported visual candidate: ",
    fr: highConfidence ? "Identité visuelle la plus probable : " : "Hypothèse visuelle la mieux étayée : ",
    de: highConfidence ? "Wahrscheinlichste visuelle Identität: " : "Am besten gestützte visuelle Vermutung: ",
    es: highConfidence ? "Identidad visual más probable: " : "Hipótesis visual mejor respaldada: ",
    it: highConfidence ? "Identità visiva più probabile: " : "Ipotesi visiva meglio supportata: ",
    ru: highConfidence ? "Наиболее вероятная визуальная идентификация: " : "Наиболее обоснованная визуальная версия: ",
    zh: highConfidence ? "最可能的视觉身份：" : "最有依据的视觉候选：",
    ja: highConfidence ? "最も可能性の高い視覚的な同定：" : "画像から最も有力な候補：",
  };
  return labels[language] || labels.en;
}

function visualEvidenceLabel(language) {
  const labels = {
    ar: "القرائن البصرية: ",
    en: "Visual evidence: ",
    fr: "Indices visuels : ",
    de: "Sichtbare Hinweise: ",
    es: "Indicios visuales: ",
    it: "Indizi visivi: ",
    ru: "Визуальные признаки: ",
    zh: "视觉依据：",
    ja: "視覚的な根拠：",
  };
  return labels[language] || labels.en;
}

function unverifiedLocationText(language) {
  const labels = {
    ar: "لم يذكر المصدر مكان العرض بوضوح.",
    en: "The source does not clearly state where it is displayed.",
    fr: "La source ne précise pas clairement son lieu d’exposition.",
    de: "Die Quelle nennt den Ausstellungsort nicht eindeutig.",
    es: "La fuente no indica claramente dónde se exhibe.",
    it: "La fonte non indica chiaramente dove è esposto.",
    ru: "Источник не указывает, где именно экспонат выставлен.",
    zh: "来源未明确说明其展出地点。",
    ja: "出典には展示場所が明確に記載されていません。",
  };
  return labels[language] || labels.en;
}

function formatScannerResult(observation, sources, mode, language, confidenceByField = {}) {
  const [seeing, location, story, highlights, , , uncertain, periodUnconfirmed, typeUnspecified] = scanOutputLabels(language);
  const identity = String(observation.identity || "").trim();
  const visualCandidateIdentity = identity
    ? ""
    : String(observation.visualCandidateIdentity || observation.candidateIdentities?.[0] || "").trim();
  const visualCandidateEvidence = identity
    ? ""
    : String(observation.visualCandidateEvidence || observation.identityEvidence || "").trim();
  const placeConfidence = confidenceByField?.place;
  const periodConfidence = confidenceByField?.period;
  const rawObjectType = String(observation.objectType || "").trim();
  const objectType = /^(artifact|object|other|scene|book_page|site_or_monument|relief_or_inscription)$/iu.test(rawObjectType)
    ? ""
    : rawObjectType;
  const candidatePeriod = meaningfulVisionText(observation.candidatePeriod);
  const confirmedPeriod = meaningfulVisionText(observation.period);
  const titlePeriod = identity
    ? confirmedPeriod && (periodConfidence === "high" || periodConfidence === "medium" || observation.historicalEvidenceConfirmed === true)
      ? confirmedPeriod
      : periodUnconfirmed
    : candidatePeriod || periodUnconfirmed;
  const identityTitle = mode === "objects"
    ? [objectType || typeUnspecified, identity || visualCandidateIdentity, titlePeriod].join(" | ")
    : "";
  const locationParts = placeConfidence === "low" ? [] : [observation.country, observation.city, observation.place, observation.siteLocation]
    .filter((part) => typeof part === "string" && part.trim())
    .map((part) => part.trim());
  const section = (title, content) => {
    const text = Array.isArray(content) ? content.filter(Boolean).join("\n") : String(content || "").trim();
    return text ? `${title}\n${text}` : "";
  };
  const allowHistoricalContext = mode !== "objects" || observation.historicalEvidenceConfirmed === true;
  const facts = allowHistoricalContext ? [
    observation.period ? (language === "ar" ? "الفترة المحتملة: " : "Probable period: ") + observation.period : "",
    observation.periodClues?.join("، "),
    observation.writingHistory,
    observation.objectOrTextPurpose,
    placeConfidence === "low" ? "" : observation.siteHistory,
  ].filter((part) => typeof part === "string" && part.trim()).join(" ") : "";
  const rawSourceConflict = String(observation.sourceConflicts || "").trim();
  const sourceConflictText = /لا يوجد تعارض|no conflict|لا يوجد اختلاف/i.test(rawSourceConflict)
    ? ""
    : rawSourceConflict;
  let storyText = allowHistoricalContext ? [
    observation.contextualStory,
    observation.interpretation,
    facts,
    observation.historicalVerification ? "تحقق تاريخي: " + observation.historicalVerification : "",
    sourceConflictText ? "اختلاف المصادر: " + sourceConflictText : "",
  ].filter(Boolean).join("\n") : "";
  if (identity && observation.historicalEvidenceConfirmed === false) {
    storyText = language === "ar"
      ? "القرائن البصرية تدعم الاسم، لكنها لا تكفي وحدها لتأكيد التاريخ أو الموقع."
      : "Visual clues support the name, but do not by themselves confirm its date or location.";
  }
  if (mode === "objects" && !observation.verifiedLocation && observation.historicalEvidenceConfirmed !== true && !identity) {
    storyText = "";
  }
  const unconfirmedAttribution = /ليس دليل|not evidence|مكتوب أسفل|written below/i;
  const provenanceFacts = allowHistoricalContext ? [
    observation.discoverer && !unconfirmedAttribution.test(observation.discoverer) ? (language === "ar" ? "المكتشف المؤكد: " : "Confirmed discoverer: ") + observation.discoverer : "",
    observation.discoveryDate && !unconfirmedAttribution.test(observation.discoveryDate) ? (language === "ar" ? "تاريخ الاكتشاف: " : "Discovery date: ") + observation.discoveryDate : "",
    observation.creationDate && !unconfirmedAttribution.test(observation.creationDate) ? (language === "ar" ? "تاريخ الإنشاء أو الإسناد: " : "Creation/attribution date: ") + observation.creationDate : "",
    observation.studyAttribution && !unconfirmedAttribution.test(observation.studyAttribution) ? (language === "ar" ? "الدارس أو الناشر الأكاديمي: " : "Studying/publishing archaeologist: ") + observation.studyAttribution : "",
    observation.publicationAttribution && !unconfirmedAttribution.test(observation.publicationAttribution) ? (language === "ar" ? "من نشر التوثيق: " : "Publication attribution: ") + observation.publicationAttribution : "",
    observation.publicationDate && !unconfirmedAttribution.test(observation.publicationDate) ? (language === "ar" ? "تاريخ النشر: " : "Publication date: ") + observation.publicationDate : "",
  ].filter(Boolean) : [];
  if (provenanceFacts.length) storyText = [storyText, ...provenanceFacts].filter(Boolean).join("\n");
  if (observation.printedTextTranslation) {
    storyText = (storyText ? storyText + "\n" : "") +
      "ترجمة النص الظاهر في الصورة: " + observation.printedTextTranslation;
  }
  if (mode === "hieroglyphs" && observation.translation) {
    storyText = (storyText ? storyText + "\n" : "") +
      (language === "ar" ? "الترجمة الحرفية المقترحة: " : "Suggested literal translation: ") +
      observation.translation;
  }
  if (mode === "hieroglyphs" && observation.signAnalysis) {
    storyText = [storyText, observation.signAnalysis].filter(Boolean).join("\n");
  }
  const highlightsText = [observation.significance, observation.keyFeatures, observation.visualHighlights]
    .filter((part) => typeof part === "string" && part.trim()).join("\n");
  const uncertainty = !identity && !visualCandidateIdentity && Array.isArray(observation.possibilities) && observation.possibilities.length
    ? `${uncertain}\n${observation.possibilities.join("\n")}`
    : !identity ? uncertain : "";
  const seeingText = identity
    ? `${mode === "objects" ? identityTitle : `${identity}${objectType ? " — " + objectType : ""}`}${observation.printedLabels ? "\n" + observation.printedLabels : ""}`
    : [
        visualCandidateIdentity
          ? visualCandidateLabel(language, observation.visualCandidateConfidence || observation.confidenceByField?.identity) +
            (mode === "objects" ? identityTitle : visualCandidateIdentity)
          : uncertainty,
        visualCandidateEvidence
          ? visualEvidenceLabel(language) + visualCandidateEvidence
          : "",
        objectType && (mode !== "objects" || !identityTitle.startsWith(objectType))
          ? (language === "ar" ? "نوع ظاهر مبدئيًا: " : "Preliminary visible type: ") + objectType
          : "",
        observation.visualDescription
          ? (language === "ar" ? "الوصف: " : "Description: ") + observation.visualDescription
          : "",
      ].filter(Boolean).join("\n");
  let finalSeeingText = seeingText;
  if (!identity && observation.printedLabels) {
    finalSeeingText += "\n" + (language === "ar" ? "البيانات المطبوعة: " : "Printed labels: ") + observation.printedLabels;
  }
  if (!identity && observation.visibleText) {
    const visibleText = `${language === "ar" ? "العلامات المقروءة: " : "Visible text: "}${observation.visibleText}`;
    finalSeeingText += "\n" + visibleText;
  }
  const hasLikelyHieroglyphIdentity = mode === "hieroglyphs" && [
    observation.interpretation,
    observation.contextualStory,
  ].some((value) => meaningfulVisionText(value));
  if (mode === "hieroglyphs" && !meaningfulVisionText(observation.visibleText) && !hasLikelyHieroglyphIdentity) {
    finalSeeingText = [
      language === "ar"
        ? "هذه الصورة لا تحتوي على نقوش هيروغليفية واضحة للقراءة. يُقترح استخدام ماسح الآثار بدلاً من ذلك."
        : "This image has no clearly readable hieroglyphic inscriptions. Try the artifact scanner instead.",
      finalSeeingText,
    ].filter(Boolean).join("\n");
  }
  if (!identity && observation.printedLabels && observation.historicalEvidenceConfirmed !== true) {
    finalSeeingText += "\n" + (language === "ar"
      ? "النص الظاهر في الصورة هو دليل موضوعي على ما مكتوب، وليس دليلًا بحد ذاته على وجود النسخة نفسها في أرشيف الموقع الرسمي؛ يلزم مطابقة الصورة أو سجل مرجعي مباشر."
      : "The label printed in the image supports what is written, but does not by itself prove that this exact image exists in the official archive; visual or direct catalog matching is required.");
  }
  return [
    section(seeing, finalSeeingText || observation.visualDescription),
    section(location, placeConfidence === "low"
      ? (language === "ar" ? "الموقع غير مؤكد بدقة؛ لا توجد مطابقة بصرية مرجعية موثوقة للصورة." : "Location is not confirmed; no reliable visual reference match is available.")
      : [...new Set(locationParts)].join("، ")),
    section(story, storyText),
    section(highlights, highlightsText),
  ].filter(Boolean).join("\n\n");
}

async function searchHeritageSources(query, language = "ar") {
  const q = String(query || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
  if (!q) return { sources: [], trustedSourcesAvailable: false, wikipediaAvailable: null };
  const officialSources = await searchOfficialMonumentsArchive(q);
  const dedupedSources = [...new Map([
    ...officialSources
      .filter((source) => scannerInstitutionalSourceUrlAllowed(source?.url))
      .map((source) => [source.url, { ...source, trusted: true }]),
  ].values())].slice(0, 8);
  return {
    sources: dedupedSources,
    trustedSourcesAvailable: dedupedSources.length > 0,
    wikipediaAvailable: false,
  };
}

function relatedSourceSummary(sources, language, observation = null) {
  const trustedSources = sources
    .filter((source) => source?.trusted)
    .filter((source) => !observation || scannerSourceSupportsCandidate(source, observation))
    .slice(0, 2);
  if (!trustedSources.length) return "";
  return [
    SOURCE_EVIDENCE_LABELS[language] || SOURCE_EVIDENCE_LABELS.en,
    ...trustedSources.map((source) => "- " + source.title + ": " + (source.supportedClaim || source.snippet || "")),
  ].join("\n");
}

function normalizeSearchTerms(value) {
  return String(value || "")
    .toLocaleLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .split(/\s+/)
    .filter((term) => term.length > 2)
    .filter((term, index, terms) => terms.indexOf(term) === index);
}

function scannerCandidateTerms(observation) {
  const rawTerms = normalizeSearchTerms([
    observation.identity,
    observation.visualCandidateIdentity,
    ...(Array.isArray(observation.candidateIdentities) ? observation.candidateIdentities : []),
    observation.place,
    observation.possibleLocation,
    ...(Array.isArray(observation.searchTerms) ? observation.searchTerms : []),
    ...(Array.isArray(observation.keywords) ? observation.keywords : []),
  ].filter(Boolean).join(" "));
  const aliases = {
    "نفتيس": ["nephthys", "nebthet"],
    "نبت": ["nephthys"],
    "nephthys": ["نفتيس", "نبت"],
    "nebthet": ["نفتيس", "نبت"],
    "خوفو": ["khufu"],
    "khufu": ["خوفو"],
    "زوسر": ["djoser"],
    "djoser": ["زوسر"],
    "توت": ["tut"],
    "عنخ": ["ankh"],
    "امون": ["amun"],
    "ابو": ["abu"],
    "سمبل": ["simbel"],
    "الاربعه": ["four"],
    "اربعه": ["four"],
    "جالسه": ["seated"],
    "ضخمه": ["colossal"],
    "واجهه": ["facade"],
    "جبل": ["rock"],
    "منحوت": ["cut"],
    "معبد": ["temple"],
    "خشبي": ["wooden"],
    "برونزي": ["bronze"],
    "قاعد": ["seated"],
  };
  const expandedTerms = rawTerms.flatMap((term) => [term, ...(aliases[term] || [])]);
  const genericTerms = new Set([
    "statue", "artifact", "egyptian", "ancient", "temple", "wooden",
    "bust", "plaster", "stone", "painted", "royal", "figurine",
    "تمثال", "اثري", "اثر", "مصرية", "مصري", "القديمة", "قديم",
    "ملون", "حجر", "جص", "ملكي", "نصفي", "خشبي", "ملك", "ملكه",
    "اله", "الهه", "فرعون", "ال", "في", "من", "على", "the", "and",
  ]);
  return [...new Set(expandedTerms.filter((term) => !genericTerms.has(term)))];
}

function scannerSourceSupportsCandidate(source, observation) {
  if (source?.trusted !== true) return false;
  try {
    const sourceUrl = new URL(source.url);
    const path = sourceUrl.pathname.toLowerCase().replace(/\/+$/, "") || "/";
    if (/(?:^|\/)(?:faqs?|terms(?:-and-conditions)?|privacy(?:-policy)?|historical-periods|events|children|about|news)(?:\/|$)/.test(path)) return false;
    if (sourceUrl.hostname === "egymonuments.gov.eg" || sourceUrl.hostname.endsWith(".egymonuments.gov.eg")) {
      const segments = officialMonumentPathSegments(path);
      if (segments.length < 2 ||
          !["monuments", "archaeological-sites", "collections", "museums"].includes(segments[0])) return false;
    }
  } catch {
    return false;
  }
  const identityTerms = scannerCandidateTerms(observation);
  if (identityTerms.length < 1) return false;
  const titleTerms = new Set(normalizeSearchTerms(source.title || ""));
  const snippetTerms = new Set(normalizeSearchTerms(source.snippet || ""));
  const genericIdentityTerms = new Set([
    "king", "queen", "goddess", "god", "pharaoh", "royal", "ancient",
    "egyptian", "statue", "bust", "wooden", "painted", "plaster", "stone",
    "ملك", "ملكه", "اله", "الهه", "فرعون", "ملكي", "قديم", "مصري", "مصرية",
  ]);
  const namedTerms = identityTerms.filter((term) => !genericIdentityTerms.has(term));
  return namedTerms.some((term) => titleTerms.has(term) || snippetTerms.has(term));
}

async function searchOfficialMonumentsArchive(query) {
  const genericTerms = new Set([
    "egypt", "egyptian", "ancient", "antiquities", "artifact", "artifacts",
    "statue", "statues", "temple", "tomb", "museum", "mummy", "hieroglyph",
    "مصر", "مصري", "مصرية", "اثار", "اثر", "تمثال", "تماثيل", "معبد",
    "مقبرة", "متحف", "فرعوني", "فرعونية", "قديم", "قديمة",
  ]);
  const terms = normalizeSearchTerms(query).filter((term) => !genericTerms.has(term));
  if (!terms.length) return [];
  const egyptianSignals = /مصر|فرعون|هرم|معبد|تمثال|مقبرة|نقش|اثر|آثار|اثار|سقارة|الاقصر|اسوان|أبو سمبل|دهشور|ابو سمبل|متحف|pyramid|temple|statue|tomb|artifact|egypt|pharaoh|hieroglyph|obelisk|mummy/i;
  if (!egyptianSignals.test(query)) return [];
  const fetchOptions = {
    headers: { accept: "text/html,application/xhtml+xml", "user-agent": "ATHARA-Heritage-Guide/1.0" },
    signal: AbortSignal.timeout(6000),
  };
  // The Ministry serves current catalogue pages at the language-neutral root
  // (e.g. /collections/statue-of-nephthys-6/) as well as older /ar and /en paths.
  const pageUrls = [
    `https://egymonuments.gov.eg/en/mpSearchResult?q=${encodeURIComponent(query)}`,
    `https://egymonuments.gov.eg/ar/mpSearchResult?q=${encodeURIComponent(query)}`,
    `https://egymonuments.gov.eg/mpSearchResult?q=${encodeURIComponent(query)}`,
    "https://egymonuments.gov.eg/monuments",
    "https://egymonuments.gov.eg/archaeological-sites",
    "https://egymonuments.gov.eg/museums",
    "https://egymonuments.gov.eg/collections",
    "https://egymonuments.gov.eg/ar/monuments",
    "https://egymonuments.gov.eg/ar/archaeological-sites",
    "https://egymonuments.gov.eg/ar/museums",
    "https://egymonuments.gov.eg/ar/collections",
    "https://egymonuments.gov.eg/en/monuments",
    "https://egymonuments.gov.eg/en/archaeological-sites",
    "https://egymonuments.gov.eg/en/museums",
    "https://egymonuments.gov.eg/en/collections",
  ];
  const results = new Map();
  const pageResponses = await Promise.allSettled(pageUrls.map(async (pageUrl) => {
    try {
      const response = await fetch(pageUrl, fetchOptions);
      if (!response.ok) return "";
      return response.text();
    } catch {
      console.warn("ATHARA official archive index lookup failed:", {
        path: new URL(pageUrl).pathname,
      });
      return "";
    }
  }));
  for (const pageResponse of pageResponses) {
    if (pageResponse.status !== "fulfilled" || !pageResponse.value) continue;
    const anchors = [...pageResponse.value.matchAll(/<a\s+[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)];
    for (const match of anchors) {
      const href = String(match[1] || "").trim();
      const label = String(match[2] || "")
        .replace(/<[^>]*>/g, " ")
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;/gi, "&")
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/\s+/g, " ")
        .trim();
      if (!href || !label) continue;
      const resolvedUrl = /^https?:\/\//i.test(href)
        ? href
        : href.startsWith("/")
          ? "https://egymonuments.gov.eg" + href
          : href;
      try {
        const nextUrl = new URL(resolvedUrl);
        if (!/egymonuments\.gov\.eg$/i.test(nextUrl.hostname) && !nextUrl.hostname.endsWith(".egymonuments.gov.eg")) continue;
        // Only individual object/place records are candidates; period, event,
        // news and general landing pages must never become an artifact identity.
        if (!scannerSpecificCataloguePage(nextUrl)) continue;
        const normalizedLabel = normalizeSearchTerms(label).join(" ");
        const labelMatches = terms.filter((term) => normalizedLabel.includes(term));
        if (!labelMatches.length && !terms.some((term) => nextUrl.pathname.toLowerCase().includes(term))) continue;
        const snippet = label.length > 180 ? label.slice(0, 180) : label;
        if (!results.has(nextUrl.href)) {
          results.set(nextUrl.href, {
            title: label,
            url: nextUrl.href,
            snippet,
            source: "egymonuments.gov.eg",
            trusted: true,
          });
        }
      } catch {
        continue;
      }
    }
  }
  const matchedRecords = [...results.values()].slice(0, 4);
  const enrichedRecords = await Promise.allSettled(matchedRecords.map(async (source) => {
    try {
      const response = await fetch(source.url, {
        headers: fetchOptions.headers,
        signal: AbortSignal.timeout(3500),
      });
      if (!response.ok || !/^(?:text\/html|application\/xhtml\+xml)/i.test(response.headers.get("content-type") || "")) {
        return source;
      }
      const html = await readLimitedHtml(response, 350_000);
      const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]
        ?.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 180);
      const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ||
        html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] || html;
      const snippet = main
        .replace(/<(script|style|noscript|svg|nav|header|footer|form)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
        .replace(/<(br|\/p|\/div|\/li|\/h[1-6])\b[^>]*>/gi, " ")
        .replace(/<[^>]*>/g, " ")
        .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'").replace(/\s+/g, " ").trim().slice(0, 520);
      return snippet.length >= 80 ? { ...source, title: title || source.title, snippet } : source;
    } catch (error) {
      console.warn("ATHARA official collection detail lookup failed:", {
        host: "egymonuments.gov.eg",
        reason: String(error?.message || error).slice(0, 120),
      });
      return source;
    }
  }));
  return enrichedRecords
    .filter((result) => result.status === "fulfilled")
    .map((result) => result.value)
    .slice(0, 4);
}

async function readLimitedHtml(response, maxBytes) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let html = "";
  let totalBytes = 0;
  while (totalBytes < maxBytes) {
    const { done, value } = await reader.read();
    if (done) break;
    const remaining = maxBytes - totalBytes;
    const chunk = value.subarray(0, remaining);
    html += decoder.decode(chunk, { stream: true });
    totalBytes += chunk.byteLength;
    if (chunk.byteLength < value.byteLength) break;
  }
  await reader.cancel();
  return html + decoder.decode();
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/health" && request.method === "GET") {
      const geminiConfigured = typeof env.SCANNER_GEMINI_API_KEY === "string" && Boolean(env.SCANNER_GEMINI_API_KEY.trim());
      const localOllama = !geminiConfigured && !env.AI && typeof env.SCANNER_OLLAMA_BASE_URL === "string";
      const visionProviderOrder = resolveVisionProviderOrder(env);
      const visionFallbackOrder = visionProviderOrder.slice(1);
      const searchProviderOrder = [
        ...(typeof env.AI?.websearch === "function" ? ["Cloudflare Web Search"] : []),
        ...(geminiConfigured ? ["Gemini Google Search"] : []),
        ...(typeof env.SCANNER_GROQ_API_KEY === "string" && env.SCANNER_GROQ_API_KEY.trim()
          ? ["Groq browser search"] : []),
      ];
      const searchFallbackOrder = searchProviderOrder.slice(1);
      let imageIndexStatus = {
        configured: Boolean(typeof env.SCANNER_INDEX_URL === "string" && env.SCANNER_INDEX_URL.trim()),
        available: false,
        itemCount: 0,
        model: "OpenCLIP ViT-B-32 + FAISS",
      };
      if (imageIndexStatus.configured) {
        try {
          const indexResponse = await withScannerTimeout(
            fetch(new URL("/health", env.SCANNER_INDEX_URL)),
            4_000,
            "Scanner embedding index health",
          );
          const indexPayload = await indexResponse.json().catch(() => null);
          imageIndexStatus = {
            ...imageIndexStatus,
            available: indexResponse.ok && indexPayload?.ready === true,
            itemCount: Number(indexPayload?.items) || 0,
          };
        } catch (error) {
          console.warn("[Image scanner] Embedding index health unavailable:", String(error?.message || error).slice(0, 160));
        }
      }
      const readingServiceUrl =
        typeof env.SCANNER_READING_SERVICE_URL === "string"
          ? env.SCANNER_READING_SERVICE_URL.trim()
          : typeof env.SCANNER_SERVICE_URL === "string"
            ? env.SCANNER_SERVICE_URL.trim()
            : "";
      return json({
        ok: true,
        service: "ATHARA",
        aiBound: Boolean(env.AI),
        guideModel: TEXT_MODEL,
        hieroglyphReadingService: {
          configured: Boolean(readingServiceUrl),
          authenticated: Boolean(readingServiceUrl && (
            (typeof env.SCANNER_READING_SERVICE_TOKEN === "string" && env.SCANNER_READING_SERVICE_TOKEN.trim()) ||
            (typeof env.SCANNER_SERVICE_TOKEN === "string" && env.SCANNER_SERVICE_TOKEN.trim())
          )),
        },
        visionEngines: [
          { name: "Gemini", configured: geminiConfigured, model: configuredGeminiVisionModel(env) },
          { name: "Groq", configured: typeof env.SCANNER_GROQ_API_KEY === "string" && Boolean(env.SCANNER_GROQ_API_KEY.trim()), model: env.SCANNER_GROQ_VISION_MODEL || env.SCANNER_GROQ_MODEL || "qwen/qwen3.8-27b" },
          { name: "Cloudflare Workers AI", configured: typeof env.AI?.run === "function", model: VISION_MODEL, fallbackModels: FALLBACK_VISION_MODELS },
          {
            name: "OpenRouter (free vision models)",
            configured: typeof env.SCANNER_OPENROUTER_API_KEY === "string" && Boolean(env.SCANNER_OPENROUTER_API_KEY.trim()),
            models: OPENROUTER_VISION_MODELS,
          },
        ],
        reverseImageSearch: {
          openMuseumCatalogs: geminiConfigured,
          officialCatalogGemini: geminiConfigured,
          geminiGoogleSearch: geminiConfigured,
          groqBrowserSearch: typeof env.SCANNER_GROQ_API_KEY === "string" && Boolean(env.SCANNER_GROQ_API_KEY.trim()),
          cloudflareWebSearch: typeof env.AI?.websearch === "function",
          openRouterVision: typeof env.SCANNER_OPENROUTER_API_KEY === "string" && Boolean(env.SCANNER_OPENROUTER_API_KEY.trim()),
        },
        visionProviderOrder,
        visionFallbackOrder,
        searchProviderOrder,
        searchFallbackOrder,
        imageIndex: imageIndexStatus,
        visionModel: geminiConfigured
          ? configuredGeminiVisionModel(env)
          : localOllama
            ? env.SCANNER_OLLAMA_VISION_MODEL
            : VISION_MODEL,
        visionFallbackModel: localOllama ? null : FALLBACK_VISION_MODEL,
        visionFallbackModels: localOllama ? [] : FALLBACK_VISION_MODELS,
        visionProvider: geminiConfigured ? "Gemini Vision" : localOllama ? "Ollama (local)" : "Cloudflare Workers AI",
      });
    }

    if (url.pathname === "/api/guide" && request.method === "POST") {
      const geminiKey =
        typeof env.SCANNER_GEMINI_API_KEY === "string" ? env.SCANNER_GEMINI_API_KEY.trim() : "";
      const workersAiAvailable = typeof env.AI?.run === "function";
      if (!geminiKey && !workersAiAvailable)
        return json({ error: "خدمة الذكاء الاصطناعي مش متوصلة على Worker." }, 503);
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "الطلب مش مفهوم. جرّب تاني." }, 400);
      }
      const language =
        typeof body?.language === "string" && LANGUAGES[body.language] ? body.language : "ar";
      const mode = body?.mode === "official" ? "official" : "story";
      const artifact = String(body?.artifact || "").slice(0, 120);
      const reference = String(body?.reference || "").slice(0, 5000);
      const question = String(body?.question || "").slice(0, 1200);
      if (!artifact || !reference)
        return json({ error: "مفيش معلومات مرجعية كفاية عن القطعة دي." }, 400);
      const task =
        mode === "official"
          ? "ترجم وصف الكتالوج فقط إلى اللغة المطلوبة ترجمة أمينة، من غير تلخيص أو إعادة تأليف أو إضافة معلومات. حافظ بدقة على نوع القطعة كما يحدده الاسم الرسمي، وعلى أسماء الأشخاص والآلهة والعلاقات بينهم (مثل أخ/أخت)، والضمائر والجنس والعدد والأماكن والتواريخ والنفي ودرجة اليقين. لا تحوّل تمثالًا أو نموذجًا أو تابوتًا إلى مومياء أو نوع آخر. لا تكتب عنوانًا أو اسمًا أو مكان عرض؛ التطبيق يعرض هذه الحقول مباشرة من سجل المتحف. إذا كان تعبير في المصدر ملتبسًا، انقله بصياغة محايدة ولا تخمّن."
          : "اكتب حكاية إرشادية مفصلة وممتعة للزائر تشرح هوية القطعة وشخصيتها أو رمزها وأهميتها وظروف ظهورها في الحياة الدينية أو الملكية أو الجنائزية. عندما تكون الشخصية أو الإلهة شخصًا تاريخيًا، أذكر اسمها ودورها وأشهر الحقائق المؤكدة عنها، وحكمها أو وفاتها أو معناها الرمزي فقط إذا كانت موجودة في المرجع. لا تخترع أحداثًا أو حوارات أو موتًا أو حروبًا أو تواريخ أو عادات أو صفات غير مذكورة. إذا كانت معلومة غير موجودة في المرجع، اتركها دون ذكر ولا تملأ الفراغ بتخمين. اكتب بلغتنا أو باللغة المطلوبة في حقل اللغة فقط.";
      const prompt = `اللغة المطلوبة: ${LANGUAGES[language]}.
اسم القطعة الرسمي (للتعرّف على الموضوع فقط؛ لا تعِد صياغته أو تغيّره في الإجابة): ${artifact}
النص الأصلي من سجل المتحف:
${reference}
المهمة: ${task}
${mode !== "official" && question ? "سؤال الزائر الإضافي: " + question : ""}
في وضع الترجمة الرسمية، أعد ترجمة النص الأصلي فقط، ولا تكتب الاسم الرسمي أو موقع العرض لأن التطبيق يضيفهما من بيانات المتحف. اكتب الإجابة فقط ولا تضف مصادر غير متاحة.`;
      let answer = "";
      let model = "";
      let geminiFailureCategory = geminiKey ? "not_attempted" : "not_configured";
      let workersAiFailureCategory = workersAiAvailable ? "not_attempted" : "not_configured";

      if (geminiKey) {
        try {
          const geminiModel = configuredGeminiVisionModel(env);
          const response = await fetchVisionWithRetry(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: GUIDE_SYSTEM }] },
                contents: [{ role: "user", parts: [{ text: prompt }] }],
                generationConfig: { maxOutputTokens: 850, temperature: 0.1 },
              }),
            },
            { provider: "Gemini guide", timeoutMs: 15_000, retries: 1 },
          );
          const result = await response.json();
          if (!response.ok) {
            const error = new Error(`Gemini guide returned HTTP ${response.status}.`);
            error.guideFailureCategory = `http_${response.status}`;
            throw error;
          }
          const candidateText = Array.isArray(result?.candidates?.[0]?.content?.parts)
            ? result.candidates[0].content.parts
                .map((part) => (typeof part?.text === "string" ? part.text : ""))
                .join("")
            : "";
          const failureReason = guideTextFailureReason(candidateText);
          if (failureReason) {
            const error = new Error("Gemini returned unusable guide text.");
            error.guideFailureCategory = failureReason;
            throw error;
          }
          answer = cleanGuideText(candidateText);
          model = geminiModel;
        } catch (error) {
          geminiFailureCategory =
            error?.guideFailureCategory || safeVisionFailureCategory(error?.message || error);
          console.warn(
            "[guide] Gemini guide generation failed; falling back to Workers AI.",
            geminiFailureCategory,
          );
        }
      }

      if (!answer && workersAiAvailable) {
        try {
          const result = await env.AI.run(TEXT_MODEL, {
            messages: [
              { role: "system", content: GUIDE_SYSTEM },
              { role: "user", content: prompt },
            ],
            max_tokens: 650,
            temperature: 0.1,
          });
          const candidateText = extractText(result);
          const failureReason = guideTextFailureReason(candidateText);
          if (failureReason) {
            const error = new Error("Workers AI returned unusable guide text.");
            error.guideFailureCategory = failureReason;
            throw error;
          }
          answer = cleanGuideText(candidateText);
          model = "Cloudflare Workers AI · Llama 3.1 8B";
        } catch (error) {
          workersAiFailureCategory =
            error?.guideFailureCategory || safeVisionFailureCategory(error?.message || error);
          console.error("[guide] Workers AI guide generation failed.", {
            reason: workersAiFailureCategory,
          });
        }
      }

      if (!answer) {
        return json(
          {
            error:
              mode === "official"
                ? "مش قادرين نولّد ترجمة موثوقة دلوقتي."
                : "مش قادرين نولّد شرح موثوق دلوقتي.",
            providers: {
              gemini: geminiFailureCategory,
              workersAi: workersAiFailureCategory,
            },
          },
          502,
        );
      }

      return json({ ok: true, answer, model });
    }

    if (url.pathname === "/api/scan" && request.method === "POST") {
      const geminiConfigured = typeof env.SCANNER_GEMINI_API_KEY === "string" && Boolean(env.SCANNER_GEMINI_API_KEY.trim());
      const groqVisionConfigured = typeof env.SCANNER_GROQ_API_KEY === "string" && Boolean(env.SCANNER_GROQ_API_KEY.trim());
      const localOllama = !geminiConfigured && !env.AI && typeof env.SCANNER_OLLAMA_BASE_URL === "string";
      const visionProviderOrder = resolveVisionProviderOrder(env);
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "بيانات الطلب غير صالحة." }, 400);
      }
      const includeVisionDiagnostics = body?.diagnostics === true;
      const image = body?.image;
      const enhancedImage = body?.enhancedImage;
      const language =
        typeof body?.language === "string" && LANGUAGES[body.language] ? body.language : "ar";
      const mode = body?.mode === "hieroglyphs" ? "hieroglyphs" : "objects";
      const openRouterConfigured = typeof env.SCANNER_OPENROUTER_API_KEY === "string" && Boolean(env.SCANNER_OPENROUTER_API_KEY.trim());
      const readingServiceConfigured =
        (typeof env.SCANNER_READING_SERVICE_URL === "string" && Boolean(env.SCANNER_READING_SERVICE_URL.trim())) ||
        (typeof env.SCANNER_SERVICE_URL === "string" && Boolean(env.SCANNER_SERVICE_URL.trim()));
      const reverseImageSearchConfigured = geminiConfigured || groqVisionConfigured || openRouterConfigured || Boolean(env.SCANNER_INDEX_URL) || typeof env.AI?.websearch === "function";
      if (
        mode === "hieroglyphs" &&
        !env.AI &&
        !localOllama &&
        !geminiConfigured &&
        !groqVisionConfigured &&
        !openRouterConfigured &&
        !readingServiceConfigured
      ) {
        return json(
          {
            ok: true,
            analysis: scanProviderUnavailableMessage(language),
            resultType: "unverified",
            reverseImageSearchStatus: reverseImageSearchConfigured ? "failed" : "unavailable",
            sources: [],
            trustedSourcesAvailable: false,
            wikipediaAvailable: null,
            confidenceByField: { inscription: "low", translation: "low", place: "low" },
          },
        );
      }
      const documentImage = mode === "hieroglyphs" ? body?.documentImage : undefined;
      if (typeof image !== "string")
        return json({ error: "ابعت صورة بصيغة JPG أو PNG أو WebP." }, 400);
      if (image.length > MAX_IMAGE_CHARS)
        return json({ error: "حجم الصورة كبير. اختار صورة أصغر." }, 413);
      const imageMatch = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(image);
      if (!imageMatch)
        return json({ error: "صيغة الصورة غير مدعومة. استخدم JPG أو PNG أو WebP." }, 400);
      let enhancedImageMatch = null;
      let enhancedImageBytes = null;
      if (enhancedImage !== undefined) {
        if (typeof enhancedImage !== "string")
          return json({ error: "نسخة تحسين الصورة غير صالحة." }, 400);
        if (enhancedImage.length > MAX_IMAGE_CHARS)
          return json({ error: "حجم الصورة يتجاوز الحد الأقصى المدعوم (20 ميجابايت)." }, 413);
        enhancedImageMatch = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(
          enhancedImage,
        );
        if (!enhancedImageMatch) return json({ error: "نسخة تحسين الصورة بصيغة غير مدعومة." }, 400);
        try {
          enhancedImageBytes = Uint8Array.from(atob(enhancedImageMatch[2]), (character) =>
            character.charCodeAt(0),
          );
        } catch {
          return json({ error: "نسخة تحسين الصورة تالفة أو غير صالحة." }, 400);
        }
        if (!enhancedImageBytes.length) return json({ error: "نسخة تحسين الصورة فاضية." }, 400);
        try {
          enhancedImageBytes = await compressImageForAI(enhancedImageBytes);
        } catch (error) {
          return scannerImageProcessingError(error);
        }
      }
      let documentImageMatch = null;
      let documentImageBytes = null;
      if (documentImage !== undefined) {
        if (typeof documentImage !== "string")
          return json({ error: "نسخة تجهيز النقش غير صالحة." }, 400);
        if (documentImage.length > MAX_IMAGE_CHARS)
          return json({ error: "حجم الصورة يتجاوز الحد الأقصى المدعوم (20 ميجابايت)." }, 413);
        documentImageMatch = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(
          documentImage,
        );
        if (!documentImageMatch) return json({ error: "نسخة تجهيز النقش بصيغة غير مدعومة." }, 400);
        try {
          documentImageBytes = Uint8Array.from(atob(documentImageMatch[2]), (character) =>
            character.charCodeAt(0),
          );
        } catch {
          return json({ error: "نسخة تجهيز النقش تالفة أو غير صالحة." }, 400);
        }
        if (!documentImageBytes.length) return json({ error: "نسخة تجهيز النقش فاضية." }, 400);
        try {
          documentImageBytes = await compressImageForAI(documentImageBytes);
        } catch (error) {
          return scannerImageProcessingError(error);
        }
      }
      let imageBytes;
      try {
        imageBytes = Uint8Array.from(atob(imageMatch[2]), (character) => character.charCodeAt(0));
      } catch {
        return json({ error: "ملف الصورة تالف أو غير صالح." }, 400);
      }
      if (!imageBytes.length) return json({ error: "الصورة فاضية." }, 400);
      const uploadedImageBytes = imageBytes;
      try {
        imageBytes = await compressImageForAI(imageBytes);
      } catch (error) {
        return scannerImageProcessingError(error);
      }
      // Preserve the original uploaded file separately from the resized/compressed
      // canvas image used by vision providers. Exact catalogue fingerprints must
      // be checked against the original bytes, not a lossy derivative.
      let exactMatchImageBytes = uploadedImageBytes;
      const originalImage = body?.originalImage;
      if (originalImage !== undefined) {
        if (typeof originalImage !== "string") {
          return json({ error: "الصورة الأصلية للمطابقة غير صالحة أو كبيرة." }, 400);
        }
        if (originalImage.length > MAX_IMAGE_CHARS) {
          return json({ error: "حجم الصورة يتجاوز الحد الأقصى المدعوم (20 ميجابايت)." }, 413);
        }
        const originalImageMatch = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(originalImage);
        if (!originalImageMatch) return json({ error: "صيغة الصورة الأصلية غير مدعومة." }, 400);
        try {
          exactMatchImageBytes = Uint8Array.from(atob(originalImageMatch[2]), (character) => character.charCodeAt(0));
        } catch {
          return json({ error: "الصورة الأصلية للمطابقة تالفة." }, 400);
        }
        if (!exactMatchImageBytes.length) {
          return json({ error: "الصورة الأصلية للمطابقة فاضية." }, 400);
        }
        if (exactMatchImageBytes.length > MAX_IMAGE_INPUT_BYTES) {
          return json({ error: "حجم الصورة يتجاوز الحد الأقصى المدعوم (20 ميجابايت)." }, 413);
        }
      }
      let comparisonImageBytes = imageBytes.length <= MAX_COMPARISON_IMAGE_BYTES ? imageBytes : null;
      if (body?.searchImage !== undefined) {
        if (typeof body.searchImage !== "string" || body.searchImage.length > 700_000) {
          return json({ error: "نسخة البحث البصري غير صالحة أو كبيرة." }, 400);
        }
        const searchImageMatch = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(body.searchImage);
        if (!searchImageMatch) return json({ error: "نسخة البحث البصري بصيغة غير مدعومة." }, 400);
        try {
          comparisonImageBytes = Uint8Array.from(atob(searchImageMatch[2]), (character) => character.charCodeAt(0));
        } catch {
          return json({ error: "نسخة البحث البصري تالفة أو غير صالحة." }, 400);
        }
        if (!comparisonImageBytes.length || comparisonImageBytes.length > MAX_COMPARISON_IMAGE_BYTES) {
          return json({ error: "نسخة المقارنة البصرية يجب ألا تتجاوز 1 ميجابايت." }, 413);
        }
      }
      let preScanHieroglyphReading = null;
      if (mode === "hieroglyphs") {
        const readingServiceUrl =
          typeof env.SCANNER_READING_SERVICE_URL === "string"
            ? env.SCANNER_READING_SERVICE_URL.trim()
            : typeof env.SCANNER_SERVICE_URL === "string"
              ? env.SCANNER_SERVICE_URL.trim()
              : "";
        if (readingServiceUrl) {
          try {
            const readingPrompt =
              "Read the inscription in this image. Return JSON only with visibleText, transliteration, translation, confidence, confidenceByField, reading_direction, and uncertainties. Do not describe the scene or invent signs.";
            const analysisImage = documentImageBytes || enhancedImageBytes || comparisonImageBytes || imageBytes;
            const response = await fetch(readingServiceUrl, {
              method: "POST",
              headers: {
                "content-type": "application/json",
                ...(typeof env.SCANNER_READING_SERVICE_TOKEN === "string" &&
                  env.SCANNER_READING_SERVICE_TOKEN.trim()
                  ? { authorization: `Bearer ${env.SCANNER_READING_SERVICE_TOKEN.trim()}` }
                  : typeof env.SCANNER_SERVICE_TOKEN === "string" &&
                      env.SCANNER_SERVICE_TOKEN.trim()
                    ? { authorization: `Bearer ${env.SCANNER_SERVICE_TOKEN.trim()}` }
                    : {}),
              },
              body: JSON.stringify({
                prompt: readingPrompt,
                image: `data:${detectImageMimeType(analysisImage)};base64,${bytesToBase64(analysisImage)}`,
                mode: "hieroglyph-reading",
                language,
              }),
              signal: AbortSignal.timeout(45_000),
            });
            const payload = await response.json().catch(() => null);
            if (!response.ok) throw new Error(payload?.error || `Reading service returned HTTP ${response.status}`);
            preScanHieroglyphReading = parseVisionObservation(
              typeof payload?.answer === "string"
                ? payload.answer
                : JSON.stringify(payload?.result || payload?.reading || payload || {}),
            );
            if (!hasHighHieroglyphReading(preScanHieroglyphReading)) {
              preScanHieroglyphReading = null;
            }
          } catch (error) {
            console.warn("[Image scanner] Dedicated hieroglyph reading unavailable:", String(error?.message || error).slice(0, 180));
          }
        }
      }
      const suppliedImages = Array.isArray(body?.images)
        ? body.images.slice(0, 4)
        : [];
      const additionalComparisonImages = [];
      for (const suppliedImage of suppliedImages) {
        if (typeof suppliedImage !== "string") {
          return json({ error: "إحدى صور المقارنة غير صالحة." }, 400);
        }
        if (suppliedImage.length > MAX_IMAGE_CHARS) {
          return json({ error: "حجم صورة المقارنة يتجاوز الحد الأقصى المدعوم (20 ميجابايت)." }, 413);
        }
        const suppliedImageMatch = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(
          suppliedImage,
        );
        if (!suppliedImageMatch) {
          return json({ error: "إحدى صور المقارنة بصيغة غير مدعومة." }, 400);
        }
        let suppliedImageBytes;
        try {
          suppliedImageBytes = Uint8Array.from(atob(suppliedImageMatch[2]), (character) =>
            character.charCodeAt(0),
          );
        } catch {
          return json({ error: "إحدى صور المقارنة تالفة أو غير صالحة." }, 400);
        }
        if (!suppliedImageBytes.length) {
          return json({ error: "إحدى صور المقارنة فاضية." }, 400);
        }
        if (suppliedImageBytes.length > MAX_IMAGE_INPUT_BYTES) {
          return json({ error: "حجم صورة المقارنة يتجاوز الحد الأقصى المدعوم (20 ميجابايت)." }, 413);
        }
        try {
          suppliedImageBytes = await compressImageForAI(suppliedImageBytes);
        } catch (error) {
          if (error?.code === "image_dimensions_too_large") {
            console.warn("[Image scanner] Skipping a supplemental image above the safe decode dimensions.");
            continue;
          }
          return scannerImageProcessingError(error);
        }
        if (!additionalComparisonImages.some((existing) =>
          existing.length === suppliedImageBytes.length &&
          existing.every((value, index) => value === suppliedImageBytes[index]),
        )) {
          additionalComparisonImages.push(suppliedImageBytes);
        }
      }
      const comparisonImages = [...new Map(
        [comparisonImageBytes, ...additionalComparisonImages]
          .filter((bytes) => isByteSequence(bytes) && bytes.length > 0)
          .map((bytes) => [bytes.join(","), bytes]),
      ).values()];
      const visualFingerprints = Array.isArray(body?.visualFingerprints)
        ? body.visualFingerprints.slice(0, 4)
        : [];
      if (visualFingerprints.some((fingerprint) =>
        typeof fingerprint !== "string" || !/^[0-9a-f]{32}$/i.test(fingerprint),
      )) {
        return json({ error: "بصمة الصورة البصرية غير صالحة." }, 400);
      }
      if (body?.preview === true) {
        try {
          const previewImage = enhancedImageBytes || imageBytes;
          const imageDataUrl = `data:${detectImageMimeType(previewImage)};base64,${bytesToBase64(previewImage)}`;
          if (mode === "objects" && env.SCANNER_INDEX_URL) {
            try {
              const indexResult = await searchScannerIndex(env, previewImage);
              const best = Array.isArray(indexResult?.results) ? indexResult.results[0] : null;
              const similarity = Number(best?.similarity);
              const title = String(best?.metadata?.title || best?.metadata?.name || "").trim();
              if (title && Number.isFinite(similarity) && similarity >= scannerProbableThreshold(env)) {
                return json({
                  ok: true,
                  previewAvailable: true,
                  visualDescription: `${title} — ترجيح بصري من فهرس Embeddings لا يؤكد الهوية إلا بمطابقة مرجعية.`,
                });
              }
            } catch (error) {
              console.warn("[Image scanner] Preview embedding index unavailable:", String(error?.message || error).slice(0, 160));
            }
          }
          const previewPrompt =
            mode === "hieroglyphs"
              ? "Analyze only the visible writing, symbols, and scene. Transcribe readable signs and describe uncertainty; do not identify the physical artifact, monument, site, or museum. Return JSON only: {\"visualDescription\":\"...\"}."
              : "Analyze the visible Egyptian artifact, tool, statue, monument, relief, or scene. Identify it by its strongest visible features and give one or more specific probable identities only if supported by visible clues. Do not claim solid gold or a confirmed museum/location from appearance alone. Return JSON only: {\"visualDescription\":\"...\"}.";
          let previewText = "";
          const geminiKey = typeof env.SCANNER_GEMINI_API_KEY === "string" ? env.SCANNER_GEMINI_API_KEY.trim() : "";
          const groqKey = typeof env.SCANNER_GROQ_API_KEY === "string" ? env.SCANNER_GROQ_API_KEY.trim() : "";
          if (groqKey) {
            const groqModels = [
              typeof env.SCANNER_GROQ_VISION_MODEL === "string" && env.SCANNER_GROQ_VISION_MODEL.trim()
                ? env.SCANNER_GROQ_VISION_MODEL.trim()
                : "",
              "meta-llama/llama-4-scout-17b-16e-instruct",
              "qwen/qwen3.8-27b",
            ].filter((model, index, all) => model && all.indexOf(model) === index);
            for (const groqModel of groqModels) {
              if (previewText) break;
              try {
                const response = await withScannerTimeout(
                  fetch("https://api.groq.com/openai/v1/chat/completions", {
                    method: "POST",
                    headers: { "content-type": "application/json", authorization: `Bearer ${groqKey}` },
                    body: JSON.stringify({
                      model: groqModel,
                      temperature: 0,
                      max_tokens: 300,
                      messages: [{ role: "user", content: [
                        { type: "text", text: `${previewPrompt}\nReturn useful Arabic JSON with visualDescription and uncertainties. Use no more than 300 words. Answer in ${LANGUAGES[language]}.` },
                        { type: "image_url", image_url: { url: imageDataUrl } },
                      ] }],
                    }),
                    signal: AbortSignal.timeout(2_500),
                  }),
                  2_500,
                  `Groq preview (${groqModel})`,
                );
                const payload = await response.json().catch(() => null);
                previewText = String(payload?.choices?.[0]?.message?.content || "");
              } catch (error) {
                console.warn("[Image scanner] Groq preview unavailable:", String(error?.message || error).slice(0, 160));
              }
            }
          }
          if (!previewText && geminiKey) {
            try {
              const model = configuredGeminiVisionModel(env);
              const response = await withScannerTimeout(
                fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`, {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({
                    contents: [{ role: "user", parts: [{ text: `${previewPrompt}\nAnswer in ${LANGUAGES[language]}.` }, { inlineData: { mimeType: detectImageMimeType(previewImage), data: bytesToBase64(previewImage) } }] }],
                    generationConfig: { temperature: 0, maxOutputTokens: 300, responseMimeType: "application/json" },
                  }),
                  signal: AbortSignal.timeout(2_500),
                }),
                2_500,
                "Gemini scanner preview",
              );
              const payload = await response.json().catch(() => null);
              previewText = Array.isArray(payload?.candidates?.[0]?.content?.parts)
                ? payload.candidates[0].content.parts.map((part) => String(part?.text || "")).join("")
                : "";
            } catch (error) {
              console.warn("[Image scanner] Gemini preview unavailable:", String(error?.message || error).slice(0, 160));
            }
          }
          if (!previewText && typeof env.AI?.run === "function") {
            try {
              const result = await withScannerTimeout(
                env.AI.run(VISION_MODEL, {
                  task: "query",
                  image: imageDataUrl,
                  question: `${previewPrompt}\nAnswer in ${LANGUAGES[language]}.`,
                  temperature: 0,
                  max_tokens: 220,
                  stream: false,
                }, { rejectIfBusy: true }),
                3_000,
                "Cloudflare scanner preview",
              );
              previewText = extractText(result).trim();
            } catch (error) {
              console.warn("[Image scanner] Cloudflare preview unavailable:", String(error?.message || error).slice(0, 160));
            }
          }
          const observation = parseVisionObservation(previewText.trim());
          const visualDescription = String(
            observation.visualDescription || observation.sceneDescription || observation.objectType || "",
          ).trim().slice(0, 600);
          return visualDescription
            ? json({ ok: true, previewAvailable: true, visualDescription })
            : json({ ok: true, previewAvailable: false });
        } catch (error) {
          console.warn("[Image scanner] Quick visual preview unavailable:", String(error?.message || error).slice(0, 160));
          return json({ ok: true, previewAvailable: false });
        }
      }
      const scannerIndexPromise =
        mode === "objects" && env.SCANNER_INDEX_URL
          ? searchScannerIndex(env, imageBytes)
          : Promise.resolve(null);
      const officialFingerprintPromise =
        mode === "objects" &&
        body?.originalImage !== undefined &&
        Array.isArray(EMBEDDED_CURATED_RECORDS) && EMBEDDED_CURATED_RECORDS.length
          ? (async () => {
              try {
                const directRecords = EMBEDDED_CURATED_RECORDS.filter((record) =>
                  record && (record.mode === "objects" || record.mode === "both") &&
                  Array.isArray(record.imageUrls) && record.imageUrls.length > 0 &&
                  typeof record.sourceUrl === "string" && /^https:\/\//i.test(record.sourceUrl),
                );
                const directImages = await loadOfficialCandidateImages(
                  directRecords.map((record) => ({ record, curatedFallback: true })),
                  env.ASSETS,
                );
                const variants = [exactMatchImageBytes, imageBytes, ...comparisonImages]
                  .filter((bytes, index, all) =>
                    isByteSequence(bytes) && bytes.length > 0 &&
                    all.findIndex((candidate) => candidate === bytes) === index,
                  );
                for (const variant of variants) {
                  const exactMatch = await findExactOfficialImageMatch(variant, directImages);
                  if (exactMatch) {
                    console.info("[Image scanner] Early quota-independent official image match:", exactMatch.item.id);
                    return json(
                      officialVisualMatchResponse(exactMatch, null, mode, language),
                    );
                  }
                }
              } catch (error) {
                console.warn("[Image scanner] Early official image fingerprint pass unavailable:", String(error?.message || error).slice(0, 180));
              }
              return null;
            })()
          : Promise.resolve(null);
      const visualFingerprintPromise = mode === "objects" && visualFingerprints.length
        ? Promise.resolve(findVisualFingerprintMatches(visualFingerprints))
            .then((matches) => {
              const best = matches[0];
              if (!best) return null;
              const item = {
                id: best.entry.id,
                title: best.entry.title,
                titleAr: best.entry.titleAr,
                location: best.entry.location,
                locationAr: best.entry.locationAr,
                museum: best.entry.museum,
                period: best.entry.period,
                periodAr: best.entry.periodAr,
                description: best.entry.description,
                descriptionAr: best.entry.descriptionAr,
                sourceTitle: best.entry.sourceTitle,
                sourceTitleAr: best.entry.sourceTitleAr,
                sourceUrl: best.entry.sourceUrl,
                localImageUrls: [best.entry.imageUrl],
              };
              const match = {
                item,
                url: best.entry.sourceUrl,
                engine: "Perceptual official catalog fingerprint",
                similarity: Math.max(0, 1 - best.distance / 128),
                confirmed: best.distance <= 12,
              };
              return json(officialVisualMatchResponse(match, null, mode, language));
            })
        : Promise.resolve(null);
      const scannerIndexResult = await scannerIndexPromise;
      const visualFingerprintResponse = await visualFingerprintPromise;
      if (visualFingerprintResponse) return visualFingerprintResponse;
      const [best, runnerUp] = scannerIndexResult?.results || [];
      const sameEntity = Boolean(best && runnerUp && best.entityId === runnerUp.entityId);
      const threshold = scannerIndexThreshold(env);
      if (best) {
        const decision = best.similarity >= threshold && sameEntity ? "probable" : "candidate";
        console.info("[Image scanner] FAISS decision:", {
          decision,
          reason: decision === "probable" ? "threshold-and-top-two-entity-agreement" : "insufficient-score-or-entity-agreement",
          threshold,
          bestSimilarity: best.similarity,
          topTwoSameEntity: sameEntity,
        });
        if (decision === "probable") {
          const result = scannerIndexArtifactResult(best);
          if (result) {
            // The indexed record is already the trusted source; a second LLM
            // summary request only adds latency and can fail on provider quotas.
            result.sourceStory = String(best.metadata.description || "").trim();
            if (result.sourceStory) result.analysis = result.sourceStory;
            return json(result);
          }
          console.warn("[Image scanner] FAISS hit rejected because its source URL or title is not allowed.");
        }
      } else {
        console.info("[Image scanner] FAISS decision:", { decision: "unverified", reason: "no-index-results" });
      }
      const officialFingerprintResponse = await officialFingerprintPromise;
      if (officialFingerprintResponse) return officialFingerprintResponse;

      const photoGps = readExifGps(imageBytes);

      // قاعدة المراجع اختيارية: تُحمّل كسجلات JSON موثقة في متغير ATHARA_CATALOG_JSON.
      // كل سجل: id, title, mode, keywords[], description, period, location, sourceTitle, sourceUrl.
      // لا نضيف سجلًا للنتائج المرجعية إلا لو له مصدر واضح.
      let catalog = [];
      const assetsFetch = typeof env.ASSETS?.fetch === "function" ? env.ASSETS.fetch.bind(env.ASSETS) : null;
      const developmentCatalogFallback = !assetsFetch &&
        typeof process !== "undefined" && process.env.NODE_ENV === "development";
      if (assetsFetch || developmentCatalogFallback) {
        try {
          const officialCatalogUrl = assetsFetch
            ? new URL("/egypt-monuments-official.json", "https://athara.local").toString()
            : new URL("/egypt-monuments-official.json", request.url).toString();
          const officialResponse = assetsFetch
            ? await assetsFetch(officialCatalogUrl)
            : await fetch(officialCatalogUrl, {
                headers: { accept: "application/json" },
                signal: AbortSignal.timeout(5_000),
              });
          if (officialResponse.ok) {
            const officialData = await officialResponse.json();
            catalog.push(...(Array.isArray(officialData.records) ? officialData.records : []));
          }
        } catch (error) {
          console.warn(`[Image scanner] Official catalog asset unavailable: ${String(error?.message || error).slice(0, 180)}`);
        }
      }
      try {
        const parsed = typeof env.ATHARA_CATALOG_JSON === "string"
          ? JSON.parse(env.ATHARA_CATALOG_JSON)
          : null;
        if (Array.isArray(parsed) && parsed.length > 0) {
          const catalogOverride = parsed
            .filter(
              (item) =>
                item &&
                typeof item.id === "string" &&
                typeof item.title === "string" &&
                Array.isArray(item.keywords) &&
                typeof item.sourceTitle === "string" &&
                typeof item.sourceUrl === "string" &&
                /^https:\/\//i.test(item.sourceUrl),
            );
          if (catalogOverride.length > 0) catalog = catalogOverride;
        }
      } catch {
        // Keep the official built-in catalog if the optional environment catalog is invalid.
      }
      const curatedRecordsById = new Map();
      const isValidCuratedRecord = (record) =>
        record && typeof record.id === "string" && typeof record.title === "string" &&
        Array.isArray(record.keywords) && typeof record.sourceTitle === "string" &&
        typeof record.sourceUrl === "string" && /^https:\/\//i.test(record.sourceUrl);
      for (const record of EMBEDDED_CURATED_RECORDS) {
        if (isValidCuratedRecord(record)) curatedRecordsById.set(record.id, record);
      }
      if (assetsFetch) {
        try {
          const curatedUrl = new URL("/egypt-monuments-curated.json", "https://athara.local").toString();
          const curatedResponse = await assetsFetch(curatedUrl);
          if (curatedResponse.ok) {
            const curatedData = await curatedResponse.json();
            const curatedRecords = Array.isArray(curatedData?.records) ? curatedData.records : [];
            for (const record of curatedRecords) {
              if (isValidCuratedRecord(record)) curatedRecordsById.set(record.id, record);
            }
          }
        } catch (error) {
          console.warn(`[Image scanner] Curated catalogue asset unavailable: ${String(error?.message || error).slice(0, 160)}`);
        }
      }
      const existingCatalogIds = new Set(catalog.map((record) => record?.id).filter(Boolean));
      catalog.push(...[...curatedRecordsById.values()].filter((record) => !existingCatalogIds.has(record.id)));

      // Deterministic official-image pass: this does not consume any model quota.
      // It runs before AI so exact Ministry catalogue uploads still identify when
      // every hosted vision provider is rate-limited or out of daily allocation.
      if (mode === "objects" && curatedRecordsById.size > 0) {
        try {
          const directOfficialCandidates = [...curatedRecordsById.values()]
            .filter((record) =>
              (record.mode === "objects" || record.mode === "both") &&
              Array.isArray(record.imageUrls) && record.imageUrls.length > 0,
            )
            .map((record) => ({ record, curatedFallback: true }));
          const directOfficialImages = await loadOfficialCandidateImages(directOfficialCandidates, env.ASSETS);
          const directImageVariants = [
            exactMatchImageBytes,
            imageBytes,
            comparisonImageBytes,
          ].filter((bytes, index, all) =>
            isByteSequence(bytes) && bytes.length > 0 &&
            all.findIndex((candidate) => candidate === bytes) === index,
          );
          let directOfficialMatch = null;
          for (const imageVariant of directImageVariants) {
            directOfficialMatch = await findExactOfficialImageMatch(imageVariant, directOfficialImages);
            if (directOfficialMatch) break;
          }
          if (directOfficialMatch) {
            console.info("[Image scanner] Quota-independent official image fingerprint matched:", {
              artifact: directOfficialMatch.item.title,
              source: directOfficialMatch.item.sourceUrl,
            });
            return json(officialVisualMatchResponse(directOfficialMatch, null, mode, language));
          }
        } catch (error) {
          console.warn("[Image scanner] Quota-independent official image fingerprint lookup unavailable:", String(error?.message || error).slice(0, 180));
        }
      }

      const visionAttempts = [];
      const geminiVisionKey = typeof env.SCANNER_GEMINI_API_KEY === "string" ? env.SCANNER_GEMINI_API_KEY.trim() : "";
      const groqVisionKey = typeof env.SCANNER_GROQ_API_KEY === "string" ? env.SCANNER_GROQ_API_KEY.trim() : "";
      try {
        let rawVisual = "";
        let visionUsed = "";
        const antiquitiesPrompt = `أخرج استجابة واحدة فقط بصيغة JSON؛ ضعف الثقة ليس خطأ تقنياً ولا مبرراً للاعتذار. ابدأ بأفضل مرشح هوية تدعمه عدة سمات مميزة قبل الوصف، ولا تنتظر دقة 100% في التفاصيل. عند ثقة تقارب 80% أو أكثر اذكر الاسم مباشرة؛ وما دون ذلك قدّم أقوى مرشح مدعوم بصياغة احتمالية. مثال: تمثال نصفي بتاج أزرق مسطح وملامح دقيقة ورقبة طويلة يدعم نفرتيتي حتى لو كانت الجودة متوسطة. عنوان النتيجة الذي يرتبه التطبيق يجب أن يكون: [نوع القطعة] | [الاسم أو المرشح التاريخي] | [العصر]. لا تجعل الوصف العام مثل "تمثال لامرأة" العنوان؛ اتركه لتوضيح السمات بعد العنوان. املأ object_type بالنوع المحدد، وcandidate_identity بأفضل اسم تدعمه الصورة، وcandidate_period بالعصر إذا دعمته القرائن أو المعرفة التاريخية الموثوقة؛ اتركه فارغاً إذا لم يتأكد. أخرج JSON بالمفاتيح المطلوبة فقط: image_type، object_type، visual_description، candidate_identity، candidate_period، identity_evidence، possible_identities، visible_text، hieroglyph_signs_visible، search_queries، uncertainties. لا تجعل غياب تطابق كتالوج مطابق سبباً لإخفاء المرشح. لا تنقل أو تترجم الهيروغليفية؛ اذكر وجود النقش فقط إذا لزم. لا تدّعِ متحفاً أو موقعاً أو قصة كحقيقة دون مصدر مناسب. تجاهل العلامات المائية والشعارات والإطارات والخلفيات الحديثة مثل RT وCNN.`;
        const hieroglyphPrompt = `أخرج استجابة واحدة فقط بصيغة JSON؛ ضعف الثقة ليس خطأ تقنياً ولا مبرراً للاعتذار. ابدأ بمحاولة تحديد الرمز أو النص أو المشهد قبل الشرح. استخدم 80% كعتبة تقريبية: عند ثقة 80% أو أكثر اذكر الاسم مباشرة؛ وما دون ذلك قدّم أقرب قراءة أو هوية تدعمها العلامات والسياق مع درجة الثقة والأدلة وما تعذّر قراءته. افحص الخراطيش الملكية والصيغ المعروفة وكتاب الموتى، وحدد نوع النص واسم الملك عندما تدعم العلامات ذلك. إذا ظهرت عين مميزة في سياق مناسب فاقترح وجات (Wedjat / عين حورس) كأفضل مرشح؛ لا تعتبر أي شكل عين عاماً وجات تلقائياً. لا تعرض قراءة غير مؤكدة كأنها حرفية أو نهائية. استخدم شكل العلامات والألوان والتكوين في الصور المضغوطة ولا تتخذ الجودة عذراً لوصف عام. تجاهل العلامات المائية والشعارات والإطارات والخلفيات الحديثة مثل RT وCNN. أخرج JSON فقط بهذه الحقول: image_type، visibleText، transliteration، translation، interpretation، contextualStory، signAnalysis، noInscriptionMessage، source، confidence، confidenceByField، uncertainties، searchTerms. لا تضف وصفاً بصرياً أو ألواناً أو أشكالاً. عند عدم وجود كتابة مقروءة، اترك النص والترجمة الحرفية فارغين، لكن اذكر أفضل تحديد محتمل للرمز أو المشهد في interpretation أو signAnalysis إذا دعمهما الدليل، واشرح ما ينقص القراءة. اذكر المصدر فقط إذا كان موثوقاً وموجوداً فعلاً ضمن المصادر المتاحة؛ وإلا اتركه فارغاً.`;
        const modePrompt = mode === "hieroglyphs" ? hieroglyphPrompt : antiquitiesPrompt;
        const groundedDescriptionPrompt = mode === "hieroglyphs"
          ? `IDENTITY FIRST: return one JSON answer only; low confidence is not a technical failure. Identify the best-supported text, sign, or historical scene before explanation. Use 80% as an approximate confidence threshold: at or above it, name the identity directly; below it, state the best-supported candidate, confidence, visible evidence, and remaining uncertainty. A distinctive eye in a protective context can support Wedjat / Eye of Horus as the leading candidate, but a generic eye shape alone does not prove it. Check cartouches and known texts; do not state a tentative reading as a certain transcription. Medium image quality is not a reason for a generic answer: use visible signs, shape, color, and composition. Ignore added watermarks, frames, logos, and modern backgrounds. Return ONLY JSON using the hieroglyph reading schema. Do not include visualDescription, visual_description, objectType, or sceneDescription. Transcribe and translate only readable signs; when text is unreadable, leave literal transcription empty but put a supported likely sign or scene in interpretation or signAnalysis.`
          : `IDENTITY FIRST: return one JSON answer only; low confidence is not a technical failure. Use a best-match approach: when multiple distinctive features match a known artifact, name it without waiting for perfect detail; at approximately 80% confidence or higher, state the name directly, and below that present the strongest evidence-supported candidate as likely. The application formats the first result line as object_type | candidate_identity | candidate_period, so never lead with a generic description. For example: a feminine bust with a flat blue crown, refined features, and elongated neck supports "تمثال نصفي | نفرتيتي | الأسرة 18" even at medium image quality; "تمثال لامرأة مجهولة" is wrong when those clues support Nefertiti. Put the general visual description after the identity line. Do not suppress a supported candidate merely because an exact catalog-image match is unavailable. Use candidate_period only when supported; otherwise leave it empty so the app marks the period unconfirmed. Return ONLY JSON with exactly these keys: {"image_type":"artifact | site_or_monument | scene | book_page | other","object_type":"specific visible artifact type in the requested language, not just artifact","candidate_identity":"best specific historical identity supported by visible clues","candidate_period":"supported period or dynasty, otherwise empty","identity_evidence":"visible clues supporting the candidate","visual_description":"objective description of the visible object, material only if clear, pose, symbols, and condition","possible_identities":["up to three alternatives only when genuinely plausible"],"visible_text":"only text that is immediately legible, otherwise empty","hieroglyph_signs_visible":["clearly visible signs only"],"search_queries":["concise names or terms for source lookup"],"uncertainties":["what cannot be established from the image"]}. A visual candidate is not proof of the exact photographed object. Do not infer a museum, location, or history without reliable supporting evidence. Ignore added watermarks, frames, logos, and modern backgrounds.`;
        const prompt = [
          SCANNER_COMMON_SYSTEM,
          mode === "hieroglyphs" ? HIEROGLYPH_SCANNER_SYSTEM : ARTIFACT_SCANNER_SYSTEM,
          mode === "hieroglyphs" ? HIEROGLYPH_FEW_SHOT_EXAMPLES : ARTIFACT_FEW_SHOT_EXAMPLES,
          ...(mode === "objects" ? [ARTIFACT_ICONOGRAPHY_RULES] : []),
          groundedDescriptionPrompt,
          modePrompt,
          mode === "objects"
            ? `افحص القطع الأيقونية بسماتها المرئية. لقناع توت عنخ آمون، ابحث عن اجتماع الوجه الجنائزي الذهبي والنمس المخطط بالأزرق والذهب واللحية الملكية والقلادة العريضة؛ أضف "Tutankhamun funerary mask" و"قناع توت عنخ آمون الذهبي" إلى search_queries عند ظهور عدة سمات واضحة. للتمثال النصفي الأنثوي، اجتماع التاج الأزرق المسطح والوجه الأنثوي والرقبة الطويلة يجعل نفرتيتي مرشحاً مرجحاً حتى لو كانت التفاصيل الدقيقة غير واضحة. لا تجعل غياب المطابقة المرجعية سبباً لإخفاء المرشح؛ ميّز المرشح بصرياً عن الهوية المؤكدة ولا تخترع المكان أو القصة.`
            : `حدّد أفضل رمز أو قراءة أو مشهد تدعمه العلامات والسياق قبل الشرح. إذا كان الرمز عيناً مميزة، اذكر وجات (Wedjat / عين حورس) كمرشح إذا دعمت التفاصيل ذلك، ولا تساوِ العين العامة بالوجات تلقائياً. إذا ظهر خرطوش، ابحث عن أقرب اسم ملكي تدعمه العلامات مع توضيح القراءة الجزئية أو الاحتمالية. لا تخترع نصاً أو ترجمة أو مصدراً؛ استخدم حقول interpretation وsignAnalysis لمحاولة التعريف المدعومة.`,
          `Output language: ${LANGUAGES[language]}.`,
        ].join("\n\n");
        const providerSpecificGuidance = mode === "hieroglyphs"
          ? `ابدأ بأفضل تحديد محتمل للعلامة أو النص أو المشهد إذا دعمته القرائن، وسمِّ الرمز المعروف بدلاً من الاكتفاء بشكله؛ ثم اقرأ وترجم ما يظهر فقط. اعرض القراءة الجزئية كاحتمال واضح لا كحقيقة. أخرج JSON فقط حسب مخطط قراءة الهيروغليفية. إذا لم توجد كتابة مقروءة، اترك التفريغ الحرفي فارغاً لكن اذكر أي رمز أو مشهد محتمل تدعمه الصورة.`
          : `حلل القطعة المادية من سماتها المرئية، ولا تترجم النقوش. أخرج JSON فقط.`;
        const visionResponseSchema = mode === "hieroglyphs"
          ? HIEROGLYPH_READING_SCHEMA
          : GROUNDED_DESCRIPTION_SCHEMA;
        const imageForAnalysis = documentImageBytes || enhancedImageBytes || imageBytes;
        const ollamaModel =
          typeof env.SCANNER_OLLAMA_VISION_MODEL === "string" ? env.SCANNER_OLLAMA_VISION_MODEL : "gemma3:4b";
        const visionModels = localOllama ? [ollamaModel] : [VISION_MODEL];
        const geminiVisionModels = [configuredGeminiVisionModel(env)];
        const independentObservations = [];
        let visionProviderUsed = "";
        const imageDataUrl = `data:${detectImageMimeType(imageForAnalysis)};base64,${bytesToBase64(imageForAnalysis)}`;
        if (mode === "hieroglyphs" && preScanHieroglyphReading) {
          independentObservations.push(preScanHieroglyphReading);
          visionProviderUsed = "Dedicated hieroglyph reading service";
        }

        // Cloudflare-hosted Moondream is the first, fast vision path. It avoids
        // the Meta Llama license handshake and rejects busy capacity immediately.
        if (!localOllama && typeof env.AI?.run === "function") {
          try {
            const cloudflareVision = await withScannerTimeout(env.AI.run(VISION_MODEL, {
              task: "query",
              image: imageDataUrl,
              question: `${prompt}\n\n${providerSpecificGuidance}\nلغة الإجابة: ${LANGUAGES[language]}.`,
              reasoning: false,
              temperature: 0.1,
              max_tokens: 950,
              stream: false,
            }, { rejectIfBusy: true }), VISION_PROVIDER_TIMEOUT_MS.cloudflare, "Cloudflare Moondream");
            rawVisual = extractText(cloudflareVision).trim();
            if (!rawVisual) throw new Error("Cloudflare Moondream returned an empty response.");
            const observation = parseVisionObservation(rawVisual);
            if (!hasUsableVisionObservation(observation, mode)) {
              throw new Error("Cloudflare Moondream returned invalid or non-informative visual data.");
            }
            independentObservations.push(observation);
            visionUsed = VISION_MODEL;
            visionProviderUsed = "Cloudflare";
          } catch (modelError) {
            console.error(`[Image scanner] Cloudflare Moondream failed: ${String(modelError?.message || modelError)}`);
            visionAttempts.push({
              model: VISION_MODEL,
              reason: String(modelError?.message || modelError).slice(0, 180),
            });
          }
        }

        // Try independent Cloudflare-hosted vision models before leaving the
        // Cloudflare provider. Model availability can differ by account; move on
        // immediately when a model is not enabled or is temporarily unavailable.
        const cloudflareDailyQuotaExhausted = visionAttempts.some((attempt) =>
          safeVisionFailureCategory(attempt.reason) === "daily_quota_exhausted",
        );
        if (!localOllama && !independentObservations.length &&
            typeof env.AI?.run === "function" && !cloudflareDailyQuotaExhausted) {
          for (const fallbackVisionModel of FALLBACK_VISION_MODELS) {
            if (independentObservations.length) break;
            const fallbackVisionLabel = fallbackVisionModel === "@cf/mistralai/mistral-small-3.1-24b-instruct"
              ? "Mistral Small 3.1"
              : fallbackVisionModel === "@cf/meta/llama-4-scout-17b-16e-instruct"
                ? "Llama 4 Scout"
                : fallbackVisionModel;
            try {
              const fallbackVision = await withScannerTimeout(env.AI.run(fallbackVisionModel, {
                messages: [{
                  role: "system",
                  content: prompt,
                }, {
                  role: "user",
                  content: [
                    { type: "text", text: mode === "hieroglyphs"
                      ? providerSpecificGuidance
                      : "حلّل الصورة وأخرج JSON فقط بالمفاتيح المطلوبة. ابدأ بأفضل مرشح هوية تدعمه قرائن مرئية مميزة (candidate_identity)، حتى إن لم يوجد تطابق كتالوج مطابق؛ استخدم صياغة احتمالية إذا كانت الثقة أقل من 80%. اتركه فارغاً فقط إذا لم تدعم الصورة مرشحاً محدداً. سجّل الأدلة في identity_evidence ثم الوصف الموضوعي في visual_description. لا تخلط بين الشكل العام والهوية، ولا تخترع مكاناً أو قصة أو مصدراً." },
                    { type: "image_url", image_url: { url: imageDataUrl } },
                  ],
                }],
                temperature: 0.1,
                max_tokens: 1100,
                stream: false,
              }, { rejectIfBusy: true }), VISION_PROVIDER_TIMEOUT_MS.gemini, "Cloudflare " + fallbackVisionLabel + " Vision");
              rawVisual = extractText(fallbackVision).trim();
              if (!rawVisual) throw new Error("Cloudflare " + fallbackVisionLabel + " returned an empty response.");
              const observation = parseVisionObservation(rawVisual);
              if (!hasUsableVisionObservation(observation, mode)) {
                throw new Error("Cloudflare " + fallbackVisionLabel + " returned invalid or non-informative visual data.");
              }
              independentObservations.push(observation);
              visionUsed = fallbackVisionModel;
              visionProviderUsed = "Cloudflare " + fallbackVisionLabel;
            } catch (modelError) {
              console.error("[Image scanner] Cloudflare " + fallbackVisionLabel + " failed:", String(modelError?.message || modelError));
              visionAttempts.push({
                model: fallbackVisionModel,
                reason: String(modelError?.message || modelError).slice(0, 180),
              });
              if (safeVisionFailureCategory(modelError?.message || modelError) === "daily_quota_exhausted") {
                console.warn("[Image scanner] Cloudflare daily Workers AI quota is exhausted; skipping remaining Cloudflare vision models.");
                break;
              }
            }
          }
        }

        if (geminiVisionKey && needsAdditionalArtifactVision(independentObservations, mode)) {
          const geminiModel = geminiVisionModels[0];
          try {
            const geminiResponse = await fetchVisionWithRetry(
              `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent`,
              {
                method: "POST",
                headers: { "content-type": "application/json", "x-goog-api-key": geminiVisionKey },
                body: JSON.stringify({
                  systemInstruction: { parts: [{ text: prompt }] },
                  contents: [{ role: "user", parts: [
                    { text: mode === "hieroglyphs"
                      ? providerSpecificGuidance
                      : "حلّل هذه الصورة بصريًا وأعطني JSON فقط." },
                    { inlineData: { mimeType: detectImageMimeType(imageForAnalysis), data: bytesToBase64(imageForAnalysis) } },
                  ] }],
                  generationConfig: { temperature: 0, maxOutputTokens: 1100, responseMimeType: "application/json", responseSchema: visionResponseSchema },
                }),
              },
              { provider: "Gemini Vision", timeoutMs: VISION_PROVIDER_TIMEOUT_MS.gemini },
            );
            const geminiPayload = await geminiResponse.json().catch(() => null);
            if (!geminiResponse.ok) throw new Error(geminiPayload?.error?.message || `Gemini Vision returned HTTP ${geminiResponse.status}`);
            rawVisual = geminiPayload?.candidates?.[0]?.content?.parts?.map((part) => part?.text || "").join("").trim() || "";
            if (!rawVisual) throw new Error("Gemini Vision returned an empty response.");
            const observation = parseVisionObservation(rawVisual);
            if (!hasUsableVisionObservation(observation, mode)) throw new Error("Gemini Vision returned invalid visual data.");
            independentObservations.push(observation);
            visionUsed = `gemini:${geminiModel}`;
            visionProviderUsed = "Gemini";
          } catch (error) {
            console.error("[Image scanner] Gemini Vision failed:", String(error?.message || error));
            visionAttempts.push({ model: `Gemini Vision (${geminiModel})`, reason: String(error?.message || error).slice(0, 180) });
          }
        }

        const groqVisionModel =
          typeof env.SCANNER_GROQ_VISION_MODEL === "string" && env.SCANNER_GROQ_VISION_MODEL.trim()
            ? env.SCANNER_GROQ_VISION_MODEL.trim()
            : typeof env.SCANNER_GROQ_MODEL === "string" && env.SCANNER_GROQ_MODEL.trim()
              ? env.SCANNER_GROQ_MODEL.trim()
              : "qwen/qwen3.8-27b";
        if (groqVisionKey && needsAdditionalArtifactVision(independentObservations, mode)) {
          try {
            const groqResponse = await fetchVisionWithRetry(
              "https://api.groq.com/openai/v1/chat/completions",
              {
                method: "POST",
                headers: {
                  "content-type": "application/json",
                  authorization: `Bearer ${groqVisionKey}`,
                },
                body: JSON.stringify({
                  model: groqVisionModel,
                  temperature: 0,
                  max_tokens: 950,
                  response_format: { type: "json_object" },
                  messages: [{
                    role: "user",
                    content: [
                      { type: "text", text: `${prompt}\n\n${mode === "hieroglyphs" ? providerSpecificGuidance : "حلّل هذه الصورة وأخرج JSON فقط."}` },
                      {
                        type: "image_url",
                        image_url: {
                          url: `data:${detectImageMimeType(imageForAnalysis)};base64,${bytesToBase64(imageForAnalysis)}`,
                        },
                      },
                    ],
                  }],
                }),
              },
              { provider: "Groq Vision", timeoutMs: VISION_PROVIDER_TIMEOUT_MS.groq },
            );
            const groqPayload = await groqResponse.json().catch(() => null);
            if (!groqResponse.ok) throw new Error(groqPayload?.error?.message || `Groq Vision returned HTTP ${groqResponse.status}`);
            rawVisual = groqPayload?.choices?.[0]?.message?.content?.trim() || "";
            if (!rawVisual) throw new Error("Groq Vision returned an empty response.");
            const observation = parseVisionObservation(rawVisual);
            if (!hasUsableVisionObservation(observation, mode)) {
              throw new Error("Groq Vision returned invalid or non-informative visual data.");
            }
            independentObservations.push(observation);
            visionProviderUsed = "Groq";
          } catch (modelError) {
            console.error(`[Image scanner] Groq Vision (${groqVisionModel}) failed: ${String(modelError?.message || modelError)}`);
            visionAttempts.push({
              model: `Groq Vision (${groqVisionModel})`,
              reason: String(modelError?.message || modelError).slice(0, 180),
            });
          }
        }

        const openRouterVisionKey = typeof env.SCANNER_OPENROUTER_API_KEY === "string"
          ? env.SCANNER_OPENROUTER_API_KEY.trim()
          : "";
        if (openRouterVisionKey && needsAdditionalArtifactVision(independentObservations, mode)) {
          for (const openRouterModel of OPENROUTER_VISION_MODELS) {
            if (!needsAdditionalArtifactVision(independentObservations, mode)) break;
            try {
              const openRouterResponse = await fetchVisionWithRetry(
                "https://openrouter.ai/api/v1/chat/completions",
                {
                  method: "POST",
                  headers: {
                    "content-type": "application/json",
                    authorization: `Bearer ${openRouterVisionKey}`,
                    "http-referer": "https://ektaberha500-current.sssoli5005.workers.dev",
                    "x-title": "ATHARA Egyptian Heritage Scanner",
                  },
                  body: JSON.stringify({
                    model: openRouterModel,
                    reasoning: { enabled: false },
                    temperature: 0,
                    max_tokens: 1100,
                    messages: [
                      { role: "system", content: prompt },
                      {
                        role: "user",
                        content: [
                          {
                            type: "text",
                            text: mode === "hieroglyphs"
                              ? providerSpecificGuidance
                              : "حلّل الصورة نفسها كقطعة أو موقع من التراث المصري. اقترح اسمًا محددًا فقط إذا كانت السمات المرئية تدعمه، واذكر قرائنك. أخرج JSON فقط.",
                          },
                          {
                            type: "image_url",
                            image_url: { url: imageDataUrl },
                          },
                        ],
                      },
                    ],
                  }),
                },
                { provider: "OpenRouter " + openRouterModel, timeoutMs: VISION_PROVIDER_TIMEOUT_MS.groq },
              );
              const openRouterPayload = await openRouterResponse.json().catch(() => null);
              if (!openRouterResponse.ok) {
                const detail = openRouterPayload?.error?.message ||
                  openRouterPayload?.error?.metadata?.raw ||
                  (openRouterPayload?.error ? JSON.stringify(openRouterPayload.error) : "");
                throw new Error(String(detail || `OpenRouter returned HTTP ${openRouterResponse.status}`).slice(0, 180));
              }
              const openRouterMessage = openRouterPayload?.choices?.[0]?.message;
              rawVisual = extractOpenRouterMessageText(openRouterMessage);
              if (!rawVisual) {
                const finishReason = openRouterPayload?.choices?.[0]?.finish_reason;
                throw new Error(
                  "OpenRouter returned no final text" +
                  (finishReason ? " (finish_reason: " + finishReason + ")" : "") +
                  (openRouterMessage?.refusal ? ": " + String(openRouterMessage.refusal).slice(0, 100) : "."),
                );
              }
              const observation = parseVisionObservation(rawVisual);
              if (!hasUsableVisionObservation(observation, mode)) {
                throw new Error("OpenRouter returned invalid or non-informative visual data.");
              }
              independentObservations.push(observation);
              visionProviderUsed = "OpenRouter " + openRouterModel;
            } catch (modelError) {
              console.warn("[Image scanner] OpenRouter " + openRouterModel + " failed:", String(modelError?.message || modelError).slice(0, 180));
              visionAttempts.push({
                model: "OpenRouter " + openRouterModel,
                reason: String(modelError?.message || modelError).slice(0, 180),
              });
            }
          }
        }

        if (localOllama && typeof env.SCANNER_OLLAMA_BASE_URL === "string" && env.SCANNER_OLLAMA_BASE_URL.trim()) {
          const ollamaModels = [
            ["Qwen2.5-VL", typeof env.SCANNER_QWEN_VISION_MODEL === "string" && env.SCANNER_QWEN_VISION_MODEL.trim()
              ? env.SCANNER_QWEN_VISION_MODEL.trim() : "qwen2.5vl:7b"],
            ["InternVL3", typeof env.SCANNER_INTERNVL_VISION_MODEL === "string" && env.SCANNER_INTERNVL_VISION_MODEL.trim()
              ? env.SCANNER_INTERNVL_VISION_MODEL.trim() : "internvl3:8b"],
          ];
          if (typeof env.SCANNER_INTERNVL_VISION_MODEL !== "string" && typeof env.SCANNER_OLLAMA_VISION_MODEL === "string") {
            ollamaModels[0][1] = env.SCANNER_OLLAMA_VISION_MODEL.trim();
            ollamaModels.splice(1, 1);
          }
          for (const [engine, model] of ollamaModels) {
            try {
              const ollamaResponse = await fetch(new URL("/api/generate", env.SCANNER_OLLAMA_BASE_URL), {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                  model, prompt, images: [bytesToBase64(imageForAnalysis)], stream: false,
                  options: { num_predict: 1400, temperature: 0 },
                }),
                signal: AbortSignal.timeout(90_000),
              });
              const ollamaResult = await ollamaResponse.json().catch(() => null);
              if (!ollamaResponse.ok) throw new Error(ollamaResult?.error || `${engine} returned HTTP ${ollamaResponse.status}`);
              const output = typeof ollamaResult?.response === "string" ? ollamaResult.response.trim() : "";
              if (!output) throw new Error(`${engine} returned an empty response.`);
              const observation = parseVisionObservation(output);
              if (!hasUsableVisionObservation(observation, mode)) {
                throw new Error(`${engine} returned invalid or non-informative visual data.`);
              }
              independentObservations.push(observation);
            } catch (modelError) {
              console.error(`[Image scanner] ${engine} (${model}) failed: ${String(modelError?.message || modelError)}`);
              visionAttempts.push({ model: `${engine} (${model})`, reason: String(modelError?.message || modelError).slice(0, 180) });
            }
          }
        }

        let dedicatedHieroglyphReading = null;
        if (mode === "hieroglyphs" &&
            !independentObservations.some(hasHighHieroglyphReading)) {
          const readingPrompt =
            `${HIEROGLYPH_SCANNER_SYSTEM}\n\n${hieroglyphPrompt}\n` +
            "For source, use only a verified source actually supplied in the request; otherwise return an empty string. " +
            "Do not invent signs, names, dates, or translations.";
          const readingServiceUrl =
            typeof env.SCANNER_READING_SERVICE_URL === "string"
              ? env.SCANNER_READING_SERVICE_URL.trim()
              : typeof env.SCANNER_SERVICE_URL === "string"
                ? env.SCANNER_SERVICE_URL.trim()
                : "";
          if (readingServiceUrl) {
            try {
              const serviceResponse = await fetch(readingServiceUrl, {
                method: "POST",
                headers: {
                  "content-type": "application/json",
                  ...(typeof env.SCANNER_READING_SERVICE_TOKEN === "string" &&
                    env.SCANNER_READING_SERVICE_TOKEN.trim()
                    ? { authorization: `Bearer ${env.SCANNER_READING_SERVICE_TOKEN.trim()}` }
                    : typeof env.SCANNER_SERVICE_TOKEN === "string" &&
                        env.SCANNER_SERVICE_TOKEN.trim()
                      ? { authorization: `Bearer ${env.SCANNER_SERVICE_TOKEN.trim()}` }
                      : {}),
                },
                body: JSON.stringify({
                  prompt: readingPrompt,
                  image: `data:${detectImageMimeType(imageForAnalysis)};base64,${bytesToBase64(imageForAnalysis)}`,
                  mode: "hieroglyph-reading",
                  language,
                }),
                signal: AbortSignal.timeout(45_000),
              });
              const payload = await serviceResponse.json().catch(() => null);
              if (!serviceResponse.ok) {
                throw new Error(payload?.error || `Reading service returned HTTP ${serviceResponse.status}`);
              }
              const reading = parseVisionObservation(
                typeof payload?.answer === "string"
                  ? payload.answer
                  : JSON.stringify(payload?.result || payload?.reading || payload || {}),
              );
              if (hasHighHieroglyphReading(reading)) {
                independentObservations.push(reading);
                visionProviderUsed = "Dedicated hieroglyph reading service";
              } else {
                throw new Error("Dedicated reading service returned no high-confidence reading.");
              }
            } catch (error) {
              visionAttempts.push({
                model: "Dedicated hieroglyph reading service",
                reason: String(error?.message || error).slice(0, 180),
              });
            }
          }
          if (geminiVisionKey) {
            try {
              const response = await fetchVisionWithRetry(
                `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(configuredGeminiVisionModel(env))}:generateContent`,
                {
                  method: "POST",
                  headers: { "content-type": "application/json", "x-goog-api-key": geminiVisionKey },
                  body: JSON.stringify({
                    systemInstruction: { parts: [{ text: readingPrompt }] },
                    contents: [{ role: "user", parts: [
                      { text: "Read only the inscription visible in this image." },
                      { inlineData: { mimeType: detectImageMimeType(imageForAnalysis), data: bytesToBase64(imageForAnalysis) } },
                    ] }],
                    generationConfig: {
                      temperature: 0,
                      maxOutputTokens: 900,
                      responseMimeType: "application/json",
                    },
                  }),
                },
                { provider: "Gemini hieroglyph reading", timeoutMs: VISION_PROVIDER_TIMEOUT_MS.gemini },
              );
              const payload = await response.json().catch(() => null);
              if (!response.ok) throw new Error(payload?.error?.message || `Gemini reading returned HTTP ${response.status}`);
              const text = payload?.candidates?.[0]?.content?.parts?.map((part) => part?.text || "").join("").trim() || "";
              const reading = parseVisionObservation(text);
              if (hasHighHieroglyphReading(reading)) {
                independentObservations.push(reading);
                dedicatedHieroglyphReading = reading;
                visionProviderUsed = "Gemini hieroglyph reading";
              }
            } catch (error) {
              visionAttempts.push({
                model: "Gemini hieroglyph reading",
                reason: String(error?.message || error).slice(0, 180),
              });
            }
          }
          if (!independentObservations.some(hasHighHieroglyphReading) && groqVisionKey) {
            try {
              const response = await fetchVisionWithRetry(
                "https://api.groq.com/openai/v1/chat/completions",
                {
                  method: "POST",
                  headers: { "content-type": "application/json", authorization: `Bearer ${groqVisionKey}` },
                  body: JSON.stringify({
                    model: groqVisionModel,
                    temperature: 0,
                    max_tokens: 900,
                    response_format: { type: "json_object" },
                    messages: [{ role: "user", content: [
                      { type: "text", text: readingPrompt },
                      { type: "image_url", image_url: {
                        url: `data:${detectImageMimeType(imageForAnalysis)};base64,${bytesToBase64(imageForAnalysis)}`,
                      } },
                    ] }],
                  }),
                },
                { provider: "Groq hieroglyph reading", timeoutMs: VISION_PROVIDER_TIMEOUT_MS.groq },
              );
              const payload = await response.json().catch(() => null);
              if (!response.ok) throw new Error(payload?.error?.message || `Groq reading returned HTTP ${response.status}`);
              const reading = parseVisionObservation(payload?.choices?.[0]?.message?.content || "");
              if (hasHighHieroglyphReading(reading)) {
                independentObservations.push(reading);
                dedicatedHieroglyphReading = reading;
                visionProviderUsed = "Groq hieroglyph reading";
              }
            } catch (error) {
              visionAttempts.push({
                model: "Groq hieroglyph reading",
                reason: String(error?.message || error).slice(0, 180),
              });
            }
          }
          const openRouterVisionKey =
            typeof env.SCANNER_OPENROUTER_API_KEY === "string"
              ? env.SCANNER_OPENROUTER_API_KEY.trim()
              : "";
          if (!independentObservations.some(hasHighHieroglyphReading) && openRouterVisionKey) {
            for (const openRouterModel of OPENROUTER_VISION_MODELS) {
              if (independentObservations.some(hasHighHieroglyphReading)) break;
              try {
                const response = await fetchVisionWithRetry(
                  "https://openrouter.ai/api/v1/chat/completions",
                  {
                    method: "POST",
                    headers: {
                      "content-type": "application/json",
                      authorization: `Bearer ${openRouterVisionKey}`,
                    },
                    body: JSON.stringify({
                      model: openRouterModel,
                      temperature: 0,
                      max_tokens: 900,
                      response_format: { type: "json_object" },
                      messages: [{ role: "user", content: [
                        { type: "text", text: readingPrompt },
                        { type: "image_url", image_url: {
                          url: `data:${detectImageMimeType(imageForAnalysis)};base64,${bytesToBase64(imageForAnalysis)}`,
                        } },
                      ] }],
                    }),
                  },
                  { provider: `OpenRouter hieroglyph reading (${openRouterModel})`, timeoutMs: VISION_PROVIDER_TIMEOUT_MS.groq },
                );
                const payload = await response.json().catch(() => null);
                if (!response.ok) {
                  const detail = payload?.error?.message ||
                    payload?.error?.metadata?.raw ||
                    (payload?.error ? JSON.stringify(payload.error) : "");
                  throw new Error(String(detail || `OpenRouter reading returned HTTP ${response.status}`).slice(0, 180));
                }
                const reading = parseVisionObservation(
                  extractOpenRouterMessageText(payload?.choices?.[0]?.message),
                );
                if (hasHighHieroglyphReading(reading)) {
                  independentObservations.push(reading);
                  dedicatedHieroglyphReading = reading;
                  visionProviderUsed = `OpenRouter hieroglyph reading (${openRouterModel})`;
                } else {
                  throw new Error("OpenRouter returned no high-confidence reading.");
                }
              } catch (error) {
                visionAttempts.push({
                  model: `OpenRouter hieroglyph reading (${openRouterModel})`,
                  reason: String(error?.message || error).slice(0, 180),
                });
              }
            }
          }
        }



        if (!independentObservations.length) {
          // Do not stop before independent museum image retrieval. This route can
          // still return source-backed candidate leads when caption-model quotas end.
          if (mode === "objects") {
            try {
              const quotaSafeImageSearch = await searchMuseumImagesWithoutVision(
                env,
                comparisonImageBytes || imageBytes,
                language,
                visionAttempts,
              );
              if (quotaSafeImageSearch) return quotaSafeImageSearch;
            } catch (error) {
              console.warn("[Image scanner] Quota-safe museum image search failed:", String(error?.message || error).slice(0, 180));
            }
          }
          const detail = visionAttempts
            .map((attempt) => attempt.model + ": " + attempt.reason)
            .join("; ");
          throw new Error(
            "None of the configured free vision engines returned a result. " + detail,
          );
        }
        const visualObservation = combineVisionObservations(independentObservations);
        if (mode === "hieroglyphs" && dedicatedHieroglyphReading) {
          visualObservation.visibleText = dedicatedHieroglyphReading.visibleText;
          visualObservation.transliteration = dedicatedHieroglyphReading.transliteration;
          visualObservation.translation = dedicatedHieroglyphReading.translation;
          visualObservation.confidence = "high";
          visualObservation.confidenceByField = {
            ...(visualObservation.confidenceByField || {}),
            inscription: "high",
            translation: "high",
          };
        }
        const correctedObservation = mode === "objects"
          ? applyKnownArtifactCorrections(visualObservation)
          : visualObservation;
        let officialVisualMatch = null;
        const observation = mode === "objects"
          ? applyEvidenceGuard(
              correctedObservation,
              Boolean(officialVisualMatch),
              visualObservation.identity || visualObservation.visualCandidateIdentity ||
                visualObservation.candidateIdentities?.[0] || "",
            )
          : {
              ...correctedObservation,
              visualDescription: "",
              sceneDescription: "",
              objectType: "",
              identity: "",
              identityEvidence: "",
              visualCandidateIdentity: "",
              candidateIdentities: [],
              possibilities: [],
              location: "",
              possibleLocation: "",
              currentLocation: "",
              museum: "",
              city: "",
              country: "",
              place: "",
              placeEvidence: "",
              siteHistory: "",
              searchTerms: [
                correctedObservation.visibleText,
                correctedObservation.transliteration,
              ].filter((term) => typeof term === "string" && term.trim()),
            };
        const officialTextCandidates =
          mode === "objects"
            ? rankOfficialTextCandidates(catalog, observation)
            : [];
        let matchThreshold = DEFAULT_SCANNER_MATCH_THRESHOLD;
        if (
          mode === "objects" &&
          (geminiConfigured || groqVisionConfigured || openRouterConfigured)
        ) {
          try {
            matchThreshold = scannerMatchThreshold(env);
          } catch (error) {
            console.error(`[Image scanner] Invalid match threshold: ${String(error?.message || error).slice(0, 180)}`);
            return json({ error: "إعداد حدّ المطابقة البصرية غير صالح." }, 503);
          }
        }
        let geminiCatalogComparisonFailed = false;
        let openScannerComparisonSucceeded = false;
        let groqCatalogComparisonSucceeded = false;
        let openScannerSearchStatus = reverseImageSearchConfigured ? "no_match" : "unavailable";
        let openScannerRankedCandidates = [];
        let openScannerSourceCandidates = [];
        let openScannerDiscoveredCandidates = [];
        let openScannerWebSources = [];
        if (
          mode === "objects" &&
          !officialVisualMatch &&
          (geminiConfigured || groqVisionConfigured || openRouterConfigured ||
            typeof env.AI?.run === "function" || typeof env.AI?.websearch === "function")
        ) {
          // Only compare catalogue photos when the text/catalogue stage found a
          // genuinely relevant record. Broad visual keywords alone can otherwise
          // pull an unrelated curated statue into the candidate set and create a
          // false identity (for example, a generic seated statue becoming Nephthys).
          const candidates = officialTextCandidates
            .filter(({ record }) => Array.isArray(record.imageUrls) && record.imageUrls.length > 0)
            .map(({ record }) => ({ record, curatedFallback: false }));
          const candidateImages = await loadOfficialCandidateImages(candidates, env.ASSETS);
          if (candidateImages.length) {
            const referenceImage = comparisonImages[0] || imageBytes;
            // First compare the untouched upload. Browser canvas rendering and JPEG
            // recompression alter bytes even when the photographed object is identical.
            officialVisualMatch = await findExactOfficialImageMatch(exactMatchImageBytes, candidateImages);
            if (!officialVisualMatch) {
              for (const imageVariant of comparisonImages) {
                if (imageVariant === exactMatchImageBytes) continue;
                officialVisualMatch = await findExactOfficialImageMatch(imageVariant, candidateImages);
                if (officialVisualMatch) break;
              }
            }
            if (!officialVisualMatch && geminiConfigured) {
              try {
                officialVisualMatch = await compareWithOfficialCatalogPhotos(
                  referenceImage,
                  candidateImages,
                  env.SCANNER_GEMINI_API_KEY.trim(),
                  geminiVisionModels[0],
                  matchThreshold,
                );
                openScannerComparisonSucceeded = true;
              } catch (error) {
                geminiCatalogComparisonFailed = true;
                visionAttempts.push({
                  model: "Gemini official catalog comparison",
                  reason: String(error?.message || error).slice(0, 180),
                });
              }
            }
            if (!officialVisualMatch && groqVisionConfigured) {
              try {
                officialVisualMatch = await compareOfficialCatalogPhotosWithGroq(
                  referenceImage,
                  candidateImages,
                  env.SCANNER_GROQ_API_KEY.trim(),
                  typeof env.SCANNER_GROQ_VISION_MODEL === "string" && env.SCANNER_GROQ_VISION_MODEL.trim()
                    ? env.SCANNER_GROQ_VISION_MODEL.trim()
                    : typeof env.SCANNER_GROQ_MODEL === "string" && env.SCANNER_GROQ_MODEL.trim()
                      ? env.SCANNER_GROQ_MODEL.trim()
                      : "qwen/qwen3.8-27b",
                  matchThreshold,
                );
                groqCatalogComparisonSucceeded = true;
                openScannerComparisonSucceeded = true;
              } catch (error) {
                visionAttempts.push({
                  model: "Groq official catalog comparison",
                  reason: String(error?.message || error).slice(0, 180),
                });
              }
            }
            if (!officialVisualMatch && openRouterConfigured) {
              try {
                officialVisualMatch = await compareOfficialCatalogPhotosWithOpenRouter(
                  referenceImage,
                  candidateImages,
                  env.SCANNER_OPENROUTER_API_KEY.trim(),
                  OPENROUTER_VISION_MODELS[0],
                  matchThreshold,
                );
                openScannerComparisonSucceeded = true;
              } catch (error) {
                visionAttempts.push({
                  model: "OpenRouter official catalog comparison",
                  reason: String(error?.message || error).slice(0, 180),
                });
              }
            }
            if (!officialVisualMatch && !geminiConfigured && !groqVisionConfigured &&
                !openRouterConfigured && typeof env.AI?.run === "function") {
              try {
                const workersAiCandidates = candidateImages.map((candidate) => ({
                  ...candidate,
                  name: candidate.item?.title || candidate.item?.name || "",
                  museum: candidate.item?.museum || candidate.item?.currentLocation || "",
                  objectNumber: candidate.item?.objectNumber || candidate.item?.accessionNumber || "",
                  url: candidate.item?.sourceUrl || candidate.item?.url || "",
                }));
                const workersAiComparison = await compareOpenScannerCandidatesWithWorkersAI(
                  env.AI,
                  referenceImage,
                  workersAiCandidates,
                  matchThreshold,
                );
                if (workersAiComparison.match) {
                  officialVisualMatch = {
                    item: workersAiComparison.match.candidate.item,
                    engine: "Cloudflare Workers AI official catalog image comparison",
                  };
                  openScannerComparisonSucceeded = true;
                }
              } catch (error) {
                visionAttempts.push({
                  model: "Cloudflare Workers AI official catalog comparison",
                  reason: String(error?.message || error).slice(0, 180),
                });
              }
            }
          }
        }
        if (officialVisualMatch) {
          return json(
            officialVisualMatchResponse(officialVisualMatch, observation, mode, language),
          );
        }

        if (mode === "objects" && !officialVisualMatch && reverseImageSearchConfigured) {
          try {
            const probableThreshold = scannerProbableThreshold(env);
            const indexNames = scannerIndexCandidates(scannerIndexResult)
              .filter((candidate) => candidate.similarity >= probableThreshold)
              .map((candidate) => candidate.name);
            const searchObservation = indexNames.length
              ? {
                  ...observation,
                  searchTerms: [...new Set([
                    ...indexNames,
                    ...(Array.isArray(observation.searchTerms) ? observation.searchTerms : []),
                  ])].slice(0, 8),
                }
              : observation;
            const [imageSearch, textSearch, groundedSearch] = await Promise.all([
              Promise.all(comparisonImages.map((comparisonImage) => searchClevelandByImage(comparisonImage)))
                .then((results) => ({
                  candidates: [...new Map(results.flatMap((result) => result.candidates)
                    .map((candidate) => [candidate.url, candidate])).values()],
                  available: results.some((result) => result.available),
                })),
              searchOpenScannerCandidates(searchObservation, language),
              searchArtifactGroundedSources(env, searchObservation, language),
            ]);
            openScannerWebSources = groundedSearch.sources;
            const mergedCandidates = [
              ...imageSearch.candidates,
              ...textSearch.candidates,
              ...groundedSearch.candidates,
            ];
            const uniqueCandidates = [...new Map(mergedCandidates.map((candidate) => [candidate.url, candidate])).values()];
            const search = {
              candidates: uniqueCandidates.slice(0, 12),
              availableSources: textSearch.availableSources + (imageSearch.available ? 1 : 0) + groundedSearch.availableSources,
              failedSources: textSearch.failedSources + (imageSearch.available ? 0 : 1) + groundedSearch.failedSources,
            };
            openScannerDiscoveredCandidates = search.candidates;
            openScannerSourceCandidates = rankOpenScannerCandidates(search.candidates, observation);
            const candidateImages = await downloadScannerCandidateImages(search.candidates.slice(0, 8));
            let embeddingRankedCandidates = [];
            if (candidateImages.length && typeof env.AI?.run === "function") {
              try {
                const embeddingResult = await rankScannerCandidateImagesWithEmbeddings(
                  env.AI,
                  comparisonImages,
                  candidateImages,
                );
                embeddingRankedCandidates = embeddingResult.ranked;
                const embeddingOrder = new Map(embeddingRankedCandidates.map((candidate, index) => [candidate.url, index]));
                candidateImages.sort((left, right) =>
                  (embeddingOrder.get(left.url) ?? 999) - (embeddingOrder.get(right.url) ?? 999),
                );
                console.info("[Image scanner] Multimodal image embeddings ranked museum candidates:", {
                  model: embeddingResult.model,
                  count: embeddingRankedCandidates.length,
                });
              } catch (error) {
                console.warn("[Image scanner] Multimodal embedding ranking unavailable:", String(error?.message || error).slice(0, 180));
              }
            }
            if (!search.candidates.length) {
              openScannerSearchStatus = search.availableSources === 0
                ? "failed"
                : geminiConfigured || groqVisionConfigured
                  ? "no_match"
                  : "unavailable";
            } else if (!candidateImages.length) {
              openScannerSearchStatus = search.availableSources === 0
                ? "failed"
                : geminiConfigured || groqVisionConfigured
                  ? "no_match"
                  : "unavailable";
            } else if (!geminiConfigured && !groqVisionConfigured && !openRouterConfigured &&
                typeof env.AI?.run !== "function") {
              openScannerRankedCandidates = openScannerSourceCandidates.map((candidate) => ({
                ...candidate,
                similarity: null,
              }));
              openScannerSearchStatus = search.availableSources === 0 ? "failed" : "unavailable";
            } else {
              let comparison = null;
              if (geminiConfigured) {
                try {
                  comparison = await compareOpenScannerCandidates(
                    comparisonImages,
                    candidateImages.slice(0, 5),
                    env.SCANNER_GEMINI_API_KEY.trim(),
                    geminiVisionModels[0],
                    matchThreshold,
                  );
                  openScannerComparisonSucceeded = true;
                } catch (error) {
                  geminiCatalogComparisonFailed = true;
                  visionAttempts.push({
                    model: "Gemini open-catalog comparison",
                    reason: String(error?.message || error).slice(0, 180),
                  });
                }
              }
              if (!comparison?.match && groqVisionConfigured) {
                try {
                  const groqComparison = await compareOpenScannerCandidatesWithGroq(
                    comparisonImages,
                    candidateImages.slice(0, 5),
                    env.SCANNER_GROQ_API_KEY.trim(),
                    typeof env.SCANNER_GROQ_VISION_MODEL === "string" && env.SCANNER_GROQ_VISION_MODEL.trim()
                      ? env.SCANNER_GROQ_VISION_MODEL.trim()
                      : typeof env.SCANNER_GROQ_MODEL === "string" && env.SCANNER_GROQ_MODEL.trim()
                        ? env.SCANNER_GROQ_MODEL.trim()
                        : "qwen/qwen3.8-27b",
                    matchThreshold,
                  );
                  comparison = groqComparison?.match || !comparison
                    ? groqComparison
                    : {
                        ...comparison,
                        ranked: [...(comparison.ranked || []), ...(groqComparison?.ranked || [])]
                          .sort((left, right) => (right.similarity || 0) - (left.similarity || 0))
                          .slice(0, 6),
                      };
                  groqCatalogComparisonSucceeded = true;
                  openScannerComparisonSucceeded = true;
                } catch (error) {
                  visionAttempts.push({
                    model: "Groq open-catalog comparison",
                    reason: String(error?.message || error).slice(0, 180),
                  });
                }
              }
              if (!comparison?.match && openRouterConfigured) {
                try {
                  const openRouterComparison = await compareImageCandidatesWithOpenRouter(
                    comparisonImages,
                    candidateImages.slice(0, 5),
                    env.SCANNER_OPENROUTER_API_KEY.trim(),
                    OPENROUTER_VISION_MODELS[0],
                    matchThreshold,
                  );
                  comparison = openRouterComparison?.match || !comparison
                    ? openRouterComparison
                    : {
                        ...comparison,
                        ranked: [...(comparison.ranked || []), ...(openRouterComparison?.ranked || [])]
                          .sort((left, right) => (right.similarity || 0) - (left.similarity || 0))
                          .slice(0, 6),
                      };
                  openScannerComparisonSucceeded = true;
                } catch (error) {
                  visionAttempts.push({
                    model: "OpenRouter open-catalog comparison",
                    reason: String(error?.message || error).slice(0, 180),
                  });
                }
              }

              if (!comparison?.match && !geminiConfigured && !groqVisionConfigured &&
                  !openRouterConfigured && typeof env.AI?.run === "function") {
                try {
                  const workersAiComparison = await compareOpenScannerCandidatesWithWorkersAI(
                    env.AI,
                    comparisonImageBytes || imageBytes,
                    candidateImages.slice(0, 5),
                    matchThreshold,
                  );
                  comparison = workersAiComparison?.match || !comparison
                    ? workersAiComparison
                    : {
                        ...comparison,
                        ranked: [...(comparison.ranked || []), ...(workersAiComparison?.ranked || [])]
                          .sort((left, right) => (right.similarity || 0) - (left.similarity || 0))
                          .slice(0, 6),
                      };
                  openScannerComparisonSucceeded = true;
                } catch (error) {
                  visionAttempts.push({
                    model: "Cloudflare Workers AI open-catalog comparison",
                    reason: String(error?.message || error).slice(0, 180),
                  });
                }
              }

              openScannerRankedCandidates = comparison?.ranked?.length
                ? comparison.ranked
                : openScannerSourceCandidates.map((candidate) => ({ ...candidate, similarity: null }));
              openScannerSearchStatus = search.availableSources === 0
                ? "failed"
                : openScannerComparisonSucceeded
                  ? "no_match"
                  : "unavailable";

              if (comparison?.match) {
                const candidate = comparison.match.candidate;
                const catalogueStory = formatArtifactCatalogStory(candidate, language);
                const sourceStory = await summarizeTrustedSourceText(env, candidate.sourceText || "", language);
                const artifactStory = sourceStory || catalogueStory || candidate.sourceText;
                const matchedArtifact = {
                  name: candidate.name,
                  museum: candidate.museum,
                  location: candidate.currentLocation || candidate.museum || "",
                  currentLocation: candidate.currentLocation || "",
                  findSpot: candidate.findSpot || "",
                  period: candidate.period || "",
                  material: candidate.material || "",
                  provenance: candidate.provenance || "",
                  objectNumber: candidate.objectNumber,
                  url: candidate.url,
                  similarity: Math.round(comparison.match.similarity * 1000) / 1000,
                };
                const source = {
                  title: candidate.name,
                  url: candidate.url,
                  snippet: candidate.sourceText,
                  source: candidate.source,
                  trusted: true,
                };
                const matchedArtifacts = comparison.ranked
                  .filter((ranked) =>
                    typeof ranked.similarity === "number" &&
                    ranked.similarity >= matchThreshold,
                  )
                  .slice(0, 3)
                  .map((ranked) => {
                    const rankedCandidate = candidateImages.find((item) =>
                      item.url === ranked.url,
                    );
                    return {
                      name: ranked.name || rankedCandidate?.name || "",
                      museum: ranked.museum || rankedCandidate?.museum || "",
                      location: rankedCandidate?.currentLocation || rankedCandidate?.museum || "",
                      objectNumber: ranked.objectNumber || rankedCandidate?.objectNumber || "",
                      url: ranked.url || rankedCandidate?.url || "",
                      similarity: ranked.similarity,
                    };
                  })
                  .filter((artifact) => artifact.name && artifact.url);
                const matchedSources = matchedArtifacts.map((artifact) => {
                  const rankedCandidate = candidateImages.find((item) => item.url === artifact.url);
                  return {
                    title: artifact.name,
                    url: artifact.url,
                    snippet: rankedCandidate?.sourceText || "",
                    source: rankedCandidate?.source || artifact.museum || "",
                    trusted: true,
                  };
                });
                if (hasCompleteArtifactIdentification(matchedArtifact, source, artifactStory)) {
                  return json({
                    ok: true,
                    analysis: artifactStory,
                    sourceStory: artifactStory,
                    sources: matchedSources.length ? matchedSources : [source],
                    trustedSourcesAvailable: true,
                    wikipediaAvailable: null,
                    resultType: "probable",
                    identificationStatus: "probable",
                    reverseImageSearchStatus: "match",
                    confidence: "medium",
                    confidenceByField: {
                      identity: "medium",
                      place: candidate.currentLocation || candidate.museum ? "medium" : "low",
                      period: candidate.period ? "medium" : "low",
                    },
                    visualDescription: scannerVisualDescription(observation),
                    matchedArtifact,
                    matchedArtifacts,
                    candidates: [],
                    completeIdentification: true,
                    visualMatchMethod: groqCatalogComparisonSucceeded
                      ? "Cleveland visual retrieval + Cloudflare multimodal embeddings + Groq Qwen Vision reference-image verification"
                      : "Cleveland visual retrieval + Cloudflare multimodal embeddings + Gemini reference-image verification",
                  });
                }
                console.warn("[Image scanner] Visual match rejected because source metadata is incomplete.", {
                  name: candidate.name,
                  location: matchedArtifact.location,
                  source: candidate.url,
                });
              }
            }
          } catch (error) {
            if (!openScannerComparisonSucceeded && !groqCatalogComparisonSucceeded) geminiCatalogComparisonFailed = true;
            openScannerSearchStatus = openScannerSourceCandidates.length ? "unavailable" : "failed";
            visionAttempts.push({
              model: "Gemini open-catalog comparison",
              reason: String(error?.message || error).slice(0, 180),
            });
            console.error(`[Image scanner] Open catalog comparison failed: ${String(error?.message || error).slice(0, 180)}`);
          }
        }

        const specificSearchParts = (mode === "hieroglyphs"
          ? [observation.visibleText, observation.transliteration]
          : [
              ...officialTextCandidates.slice(0, 2).map((candidate) => candidate.record.title),
              ...(Array.isArray(observation.searchTerms) ? observation.searchTerms.slice(0, 3) : []),
              observation.identity || observation.visualCandidateIdentity,
              observation.printedLabels,
              observation.visibleText,
              observation.transliteration,
              observation.translation,
              observation.scriptType,
              observation.identityEvidence,
              ...(Array.isArray(observation.keywords) ? observation.keywords.slice(0, 3) : []),
            ])
          .filter((part) => typeof part === "string" && part.trim())
          .map((part) => part.trim())
          .filter((part, index, parts) => parts.indexOf(part) === index);
        const visualSearchParts = [
          observation.printedLabels,
          observation.identity,
          observation.visualDescription,
          observation.sceneDescription,
          observation.objectType,
          observation.scriptType,
          observation.visibleText,
          observation.keywords,
          observation.placeType,
          observation.period,
          observation.contextualStory,
        ].filter(Boolean).flatMap((part) => Array.isArray(part) ? part : [part]).join(" ");
        const likelyLatin = specificSearchParts.filter((part) => /[a-z]/i.test(String(part))).join(" ");
        const searchQueries = [
          { query: specificSearchParts.join(" ").slice(0, 180), language },
          {
            query: [observation.visualDescription, observation.sceneDescription, observation.objectType, observation.identity]
              .filter(Boolean).join(" ").slice(0, 180),
            language,
          },
          { query: [observation.printedLabels, observation.visibleText, observation.transliteration, observation.place].filter(Boolean).join(" ").slice(0, 180), language },
          { query: [visualSearchParts, "Egyptian antiquities museum"] .join(" ").slice(0, 180), language: "en" },
          { query: [observation.identity, observation.objectType, "Abu Simbel Luxor Egypt museum temple artifact"] .join(" ").slice(0, 180), language: "en" },
          ...(likelyLatin ? [{ query: likelyLatin.slice(0, 180), language: "en" }] : []),
          ...(language !== "en" ? [{ query: visualSearchParts.slice(0, 180), language: "en" }] : []),
        ]
          .filter((item) => item.query)
          .filter(
            (item, index, queries) =>
              queries.findIndex(
                (candidate) =>
                  candidate.query === item.query && candidate.language === item.language,
              ) === index,
          );
        const selectedSearchQueries = mode === "objects"
          ? [[
              ...officialTextCandidates.slice(0, 2).map((candidate) => candidate.record.title),
              observation.identity,
              observation.visualCandidateIdentity,
              ...(Array.isArray(observation.searchTerms) ? observation.searchTerms.slice(0, 4) : []),
              observation.objectType,
              observation.visualDescription,
              observation.visualCandidateIdentity ? "Egyptian antiquities" : "",
            ]
              .filter((part) => typeof part === "string" && part.trim())
              .join(" ")]
              .filter(Boolean)
              .map((query) => ({ query: query.slice(0, 180), language }))
          : [
              {
                query: [observation.visibleText, observation.transliteration]
                  .filter(Boolean)
                  .join(" ")
                  .slice(0, 180),
                language,
              },
              ...(observation.transliteration
                ? [{ query: observation.transliteration.slice(0, 180), language: "en" }]
                : []),
            ].filter((item) => item.query);
        const searchResults = await Promise.all(
          selectedSearchQueries.slice(0, mode === "hieroglyphs" ? 2 : 1).map(({ query, language: queryLanguage }) =>
            searchHeritageSources(query, queryLanguage),
          ),
        );
        let sources = [
          ...new Map(
            searchResults.flatMap((result) => result.sources).map((source) => [source.url, source]),
          ).values(),
        ].slice(0, 8);
        const candidateSources = [...new Map(
          [...openScannerRankedCandidates, ...openScannerSourceCandidates, ...openScannerDiscoveredCandidates]
            .map((candidate) => [candidate.url, candidate]),
        ).values()].map((candidate) => ({
          title: candidate.name,
          url: candidate.url,
          snippet: "",
          source: candidate.museum || candidate.name,
          trusted: true,
        }));
        const officialTextSources = officialTextCandidates.map(({ record }) => ({
          title: record.title,
          url: canonicalOfficialArchiveUrl(record.sourceUrl),
          snippet: record.description || "",
          source: record.sourceTitle || "",
          trusted: true,
        })).filter((source) => source.url);
        const indexCandidates = scannerIndexCandidates(scannerIndexResult);
        const probableThreshold = scannerProbableThreshold(env);
        const indexSources = indexCandidates
          .filter((candidate) => candidate.similarity >= probableThreshold)
          .map((candidate) => ({
            title: candidate.name,
            url: candidate.url,
            snippet: candidate.sourceText,
            source: candidate.source || candidate.museum || candidate.name,
            trusted: true,
          }));
        sources = [...new Map(
          [...sources, ...candidateSources, ...openScannerWebSources, ...indexSources, ...officialTextSources]
            .filter((source) => scannerInstitutionalSourceUrlAllowed(source?.url))
            .map((source) => [source.url, { ...source, trusted: true }]),
        ).values()].slice(0, 8);
        if (
          mode === "objects" &&
          observation.historicalEvidenceConfirmed !== true &&
          observation.verifiedLocation !== true
        ) {
          sources = sources.filter((source) => source?.trusted === true);
        }
        const hasVisualIdentity = mode === "objects" &&
          Boolean(observation.visualCandidateIdentity || observation.identity);
        const hasGenericOnlyIdentity = hasVisualIdentity &&
          scannerSpecificIdentityTerms(observation).length === 0;
        if (hasGenericOnlyIdentity) sources = [];
        // The trust filter above excludes broad, untrusted keyword-search pages.
        // Keep trusted museum and official-archive records as contextual references
        // even when the image itself has not been visually matched. A cited source
        // is context, not proof of the uploaded object's identity.
        const wikipediaAvailable = searchResults.some(
          (result) => result.wikipediaAvailable === true,
        );
        const trustedSourcesAvailable = candidateSources.length > 0 || openScannerWebSources.length > 0 || searchResults.some(
          (result) => result.trustedSourcesAvailable === true,
        );
        const sourceBackedSource = sources.find((source) =>
          scannerSourceSupportsVisualIdentity(source, observation),
        ) || null;
        const sourceBackedCandidate = Boolean(sourceBackedSource);
        const hasEvidenceBackedObjectIdentity = mode !== "objects" || sourceBackedCandidate;
        const hasSupportedVisualCandidate = Boolean(
          observation.visualCandidateIdentity &&
          observation.visualCandidateEvidence &&
          scannerSpecificIdentityTerms(observation).length > 0,
        );
        const resultObservation = hasEvidenceBackedObjectIdentity || hasSupportedVisualCandidate
          ? observation
          : {
              ...observation,
              identity: "",
              identityEvidence: "",
              visualCandidateIdentity: "",
              visualCandidateEvidence: "",
              candidateIdentities: [],
              possibilities: [],
            };
        const sourceBackedArtifact = mode === "objects" && sourceBackedSource
          ? scannerSourceBackedArtifact(
              sourceBackedSource,
              observation,
              [...openScannerSourceCandidates, ...openScannerDiscoveredCandidates, ...indexCandidates],
              officialTextCandidates,
            )
          : null;
        const confidenceByField = scanConfidence(observation, mode);
        const formattedAnalysis = formatScannerResult(resultObservation, sources, mode, language, confidenceByField);
        const indexedProbable = indexCandidates.some((candidate) => candidate.similarity >= probableThreshold);
        // A probable result requires a visual candidate supported by a trusted
        // source, or an image-index similarity above the configured threshold.
        // Text-only free-catalog fallback results are appended later and never
        // influence this decision.
        // Search-result presence alone is not image evidence. A candidate becomes
        // probable only when the visual identity is independently supported,
        // the image index clears its threshold, or the image-comparison engine
        // produced an above-threshold ranked visual score.
        const visuallyRankedCandidate = openScannerRankedCandidates.some(
          (candidate) =>
            typeof candidate.similarity === "number" &&
            Number.isFinite(candidate.similarity) &&
            candidate.similarity >= matchThreshold,
        );
        const probableArtifact =
          indexCandidates.find((candidate) => candidate.similarity >= probableThreshold) ||
          openScannerRankedCandidates.find((candidate) =>
            typeof candidate.similarity === "number" && candidate.similarity >= matchThreshold,
          );
        const probableArtifactSource = probableArtifact
          ? sources.find((source) => source.url === probableArtifact.url)
          : null;
        const probableArtifactStory = probableArtifact
          ? probableArtifact.description || probableArtifact.sourceText || probableArtifactSource?.snippet || ""
          : "";
        const completeProbableIdentification = Boolean(probableArtifact) &&
          hasCompleteArtifactIdentification(probableArtifact, probableArtifactSource, probableArtifactStory);
        const identificationStatus = completeProbableIdentification && (indexedProbable || visuallyRankedCandidate)
          ? "probable"
          : "unverified";
        let responseSources = probableArtifact
          ? sources.filter((source) => source.url === probableArtifact.url)
          : [...new Map([...sources, ...openScannerWebSources]
              .filter((source) => scannerInstitutionalSourceUrlAllowed(source?.url))
              .map((source) => [source.url, { ...source, trusted: true }])).values()];
        const responseSourceText = probableArtifact?.description || responseSources
          .filter((source) => source?.trusted === true && typeof source.snippet === "string")
          .slice(0, 1)
          .map((source) => source.snippet)
          .filter(Boolean)
          .join("\n");
        // Free public fallback when no confident identification yet — no API keys needed.
        // مشغولة فقط عندما يكون SCANNER_FREE_FALLBACK_ENABLES مضبوطًا على "true".
        // لو انتهت حصة الأدوات المدفوعة أو تعذرت، تعمل المصادر المجانية تلقائيًا وتجيب اسم القطعة وقصتها ومكانها ومصدرها.
        // Enable the no-key public-catalog fallback by default. Set the variable
        // explicitly to "false" only to disable it for diagnostics.
        const freeFallbackEnabled =
          typeof env.SCANNER_FREE_FALLBACK_ENABLED === "string"
            ? env.SCANNER_FREE_FALLBACK_ENABLED.trim().toLowerCase() !== "false"
            : true;

        let freeFallbackCandidate = null;
        if (
          mode === "objects" &&
          identificationStatus === "unverified" &&
          freeFallbackEnabled &&
          responseSources.length < 2
        ) {
          const freeFallback = await freeArtifactIdentificationFallback(observation, language);
          if (freeFallback?.sources?.length) {
            // Keep free catalog hits as explicit research leads, never as confirmed visual matches.
            responseSources = [...new Map(
              [...responseSources, ...freeFallback.sources].map((source) => [source.url, source]),
            ).values()].slice(0, 8);
            if (freeFallback.name || freeFallback.story || freeFallback.location) {
              freeFallbackCandidate = {
                name: freeFallback.name || "",
                description: freeFallback.story || "",
                location: freeFallback.location || "",
                confidence: "low",
                status: "research_candidate",
                visuallyMatched: false,
                sources: freeFallback.sources.slice(0, 5),
              };
            }
          }
        }

        // Preserve one useful catalogue lead for the visitor when visual matching
        // is inconclusive. It is explicitly returned as research context, never as
        // a confirmed identification.
        const researchCandidate = hasGenericOnlyIdentity
          ? null
          : [
              sourceBackedArtifact,
              freeFallbackCandidate,
              ...openScannerSourceCandidates,
              ...indexCandidates,
              ...sources.map((source) => ({
                name: source.title,
                description: source.snippet || "",
                source: source.source || "",
                url: source.url,
                status: "research_candidate",
                visuallyMatched: false,
              })),
              ...(officialTextCandidates[0]?.record ? [{
                name: officialTextCandidates[0].record.title || "",
                location: "",
                description: officialTextCandidates[0].record.description || "",
                source: officialTextCandidates[0].record.sourceTitle || "",
                url: canonicalOfficialArchiveUrl(officialTextCandidates[0].record.sourceUrl),
                status: "research_candidate",
                visuallyMatched: false,
              }] : []),
            ].find((candidate) =>
              candidate?.name && candidate?.url,
            ) || null;
        if (researchCandidate?.url && !responseSources.some((source) => source.url === researchCandidate.url)) {
          if (scannerInstitutionalSourceUrlAllowed(researchCandidate.url)) {
            responseSources = [
              ...responseSources,
              {
                title: researchCandidate.name || "Museum catalogue record",
                url: researchCandidate.url,
                snippet: researchCandidate.description || researchCandidate.sourceText || "",
                source: researchCandidate.source || researchCandidate.museum || "Museum catalogue",
                trusted: true,
              },
            ].slice(0, 8);
          }
        }

        console.info("[Image scanner] Final decision:", {
          decision: identificationStatus,
          reason: sourceBackedCandidate
            ? "trusted-source-support"
            : indexedProbable
              ? "medium-faiss-match-with-source"
              : officialTextCandidates.length
                ? "local-official-text-correlation"
                : openScannerSourceCandidates.length
                  ? "trusted-source-text-overlap"
                : "no-sufficient-source-match",
          sourcesChecked: sources.map((source) => source.source || source.title),
        });
        const relatedContext = mode === "objects" && !officialVisualMatch && sourceBackedCandidate
          ? relatedSourceSummary(responseSources, language, observation)
          : "";
        const freeCandidateContext = freeFallbackCandidate
          ? [
              language === "ar" ? "مرشحات بحث من كتالوجات عامة (غير مؤكدة بصريًا)" : "Public-catalog research leads (not visually confirmed)",
              freeFallbackCandidate.name
                ? (language === "ar" ? "اسم مرشح: " : "Candidate name: ") + freeFallbackCandidate.name
                : "",
              freeFallbackCandidate.location
                ? (language === "ar" ? "الموقع الوارد في بيانات المصدر: " : "Location listed by source: ") + freeFallbackCandidate.location
                : "",
              freeFallbackCandidate.description
                ? (language === "ar" ? "معلومات المصدر: " : "Source information: ") + freeFallbackCandidate.description
                : "",
              language === "ar"
                ? "هذه نتائج بحث نصي مساعدة وليست تطابقًا للصورة. يلزم التحقق من صورة الكتالوج قبل اعتماد الهوية أو الموقع."
                : "These are text-search leads, not an image match. Verify the catalog image before accepting the identity or location.",
            ].filter(Boolean).join("\n")
          : "";
        const researchLeadContext = identificationStatus === "unverified" && responseSources.length
          ? [
              language === "ar"
                ? "سجلات ومصادر أثرية مرتبطة بنتائج البحث (ليست تطابقًا بصريًا مؤكدًا):"
                : "Related museum and archaeological catalogue records (not a confirmed visual match):",
              ...responseSources.slice(0, 4).map((source) =>
                "- " + source.title + ": " + String(source.snippet || source.supportedClaim || "").slice(0, 900)),
            ].join("\n")
          : "";
        const analysis = identificationStatus === "probable"
          ? [formattedAnalysis, relatedContext, freeCandidateContext, researchLeadContext]
              .filter(Boolean).join("\n\n")
          : formattedAnalysis;
        const reviewedAnalysis = reviewGroundedScannerResponse(analysis, sources);
        const responseCandidates = [...new Map([
          ...openScannerSourceCandidates,
          ...openScannerRankedCandidates,
          ...indexCandidates,
          ...(freeFallbackCandidate ? [freeFallbackCandidate] : []),
        ].map((candidate) => [candidate.url || candidate.name, candidate])).values()]
          .filter((candidate) =>
            typeof candidate.similarity === "number" && Number.isFinite(candidate.similarity),
          )
          .slice(0, 5);
        const sourceStory = identificationStatus === "probable"
          ? cleanScannerSourceStory(probableArtifact?.description || responseSourceText)
          : "";
        const reverseImageSearchStatus = mode === "hieroglyphs"
          ? "unavailable"
          : identificationStatus === "probable" && probableArtifact
          ? "no_match"
          : openScannerSearchStatus === "failed" ||
              (geminiCatalogComparisonFailed && !openScannerComparisonSucceeded && !groqCatalogComparisonSucceeded)
            ? "failed"
            : openScannerSearchStatus;
        return json({
          ok: true,
          analysis: reviewedAnalysis,
          sourceStory,
          sources: responseSources,
          trustedSourcesAvailable,
          wikipediaAvailable,
          resultType: mode === "objects" ? identificationStatus : "ai_guess",
          identificationStatus: mode === "objects" ? identificationStatus : "unverified",
          reverseImageSearchStatus,
          visualDescription: scannerVisualDescription(resultObservation),
          ...(mode === "hieroglyphs"
            ? {
                hieroglyphsNeedCloseup:
                  !meaningfulVisionText(observation.visibleText) ||
                  !meaningfulVisionText(observation.translation) ||
                  confidenceLevel(confidenceByField.translation) !== "high",
              }
            : {}),
          ...(mode === "objects"
            ? {
                visualDescription: scannerVisualDescription(resultObservation),
                visualHypotheses: Array.isArray(resultObservation.possibilities)
                  ? resultObservation.possibilities.slice(0, 3)
                  : [],
                candidates: responseCandidates,
                ...(identificationStatus === "probable" && probableArtifact
                  ? {
                      matchedArtifact: {
                        ...probableArtifact,
                        name: cleanScannerArtifactName(probableArtifact.name),
                        description: cleanScannerSourceStory(
                          probableArtifact.description || probableArtifact.sourceText || "",
                        ),
                      },
                    }
                  : {}),
                ...(identificationStatus === "unverified" && researchCandidate
                    ? {
                        researchCandidate: {
                          ...researchCandidate,
                          name: cleanScannerArtifactName(researchCandidate.name),
                          description: cleanScannerSourceStory(
                            researchCandidate.description || researchCandidate.sourceText || "",
                          ),
                          visuallyMatched: false,
                          sourceBacked: Boolean(
                            sourceBackedSource && researchCandidate.url === sourceBackedSource.url,
                          ),
                          status: "research_candidate",
                        },
                      }
                    : {}),
                visualMatchMethod: indexCandidates.length ? "OpenCLIP ViT-B-32 + FAISS candidates" : "visual observation; no confirmed image match",
              }
            : {}),
          confidence: mode === "objects" ? identificationStatus === "probable" ? "medium" : "low" : observation.confidence || "غير محسوبة",
          confidenceByField,
          model: independentObservations.length > 1
            ? `Free visual consensus (${independentObservations.length} engines)`
            : localOllama
              ? `Ollama - ${visionUsed || env.SCANNER_OLLAMA_VISION_MODEL || ollamaModel}`
              : visionUsed === VISION_MODEL
                ? "Cloudflare Workers AI - Moondream 3.1"
                : visionUsed === "@cf/mistralai/mistral-small-3.1-24b-instruct"
                ? "Cloudflare Workers AI - Mistral Small 3.1"
                : visionUsed === "@cf/meta/llama-4-scout-17b-16e-instruct"
                  ? "Cloudflare Workers AI - Llama 4 Scout"
                  : `Free visual consensus (${independentObservations.length} engine)`,
          visionDiagnostics: {
            provider: visionProviderUsed || (independentObservations.length > 1 ? "Independent visual consensus" : localOllama ? "Ollama (local)" : "Unknown"),
            providerOrder: visionProviderOrder,
            fallbackOrder: visionProviderOrder.slice(1),
            enginesCompleted: independentObservations.length,
            usedFallback: Boolean(visionProviderUsed && visionProviderUsed !== "Cloudflare"),
            failedAttempts: visionAttempts.map((attempt) => ({
              engine: attempt.model,
              category: safeVisionFailureCategory(attempt.reason),
            })),
          },
          imageIndexDiagnostics: {
            configured: scannerIndexResult?.configured === true,
            available: scannerIndexResult?.available === true,
            itemCount: Number(scannerIndexResult?.itemCount) || 0,
            topSimilarity:
              typeof scannerIndexResult?.results?.[0]?.similarity === "number"
                ? scannerIndexResult.results[0].similarity
                : null,
            threshold: scannerIndexThreshold(env),
            model: "OpenCLIP ViT-B-32 + FAISS",
          },
          photoGps,
        });
      } catch (error) {
        const detail = String(error?.message || error).slice(0, 500);
        console.error(`[Image scanner] Vision analysis failed: ${detail}`);
        const needsAgreement = /agree|license|acceptable use|policy/i.test(detail);
        return json(
          {
            ok: true,
            analysis: needsAgreement && language === "ar"
              ? "خدمة تحليل الصور محتاجة تفعيل موافقة ترخيص نموذج الرؤية في Cloudflare قبل أول استخدام. لازم صاحب الحساب يراجع ويوافق بنفسه."
              : scanProviderUnavailableMessage(language, visionAttempts),
            resultType: "unverified",
            reverseImageSearchStatus: reverseImageSearchConfigured ? "failed" : "unavailable",
            sources: [],
            trustedSourcesAvailable: false,
            wikipediaAvailable: null,
            licenseAgreementRequired: needsAgreement,
            confidenceByField: mode === "hieroglyphs"
              ? { inscription: "low", translation: "low", place: "low" }
              : { identity: "low", place: "low", period: "low" },
            visionDiagnostics: {
              provider: localOllama ? "Ollama (local)" : "No vision engine completed",
              providerOrder: visionProviderOrder,
              fallbackOrder: visionProviderOrder.slice(1),
              configuredProviders: {
                Cloudflare: typeof env.AI?.run === "function",
                Gemini: Boolean(geminiVisionKey),
                Groq: Boolean(groqVisionKey),
                OpenRouter: typeof env.SCANNER_OPENROUTER_API_KEY === "string" && Boolean(env.SCANNER_OPENROUTER_API_KEY.trim()),
              },
              cloudflareFallbackModels: typeof env.AI?.run === "function" ? FALLBACK_VISION_MODELS : [],
              failedAttempts: visionAttempts.map((attempt) => ({
                engine: attempt.model,
                category: safeVisionFailureCategory(attempt.reason),
                ...(includeVisionDiagnostics ? { reason: safeVisionDiagnosticReason(attempt.reason, env) } : {}),
              })),
            },
          },
        );
      }
    }
    if (typeof env.ASSETS?.fetch === "function") return env.ASSETS.fetch(request);
    return new Response(JSON.stringify({ error: "المسار غير متاح في بيئة التشغيل الحالية." }), {
      status: 404,
      headers: { "content-type": "application/json" },
    });
  },
};
