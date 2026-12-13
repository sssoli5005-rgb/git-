import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Landmark,
  Image as ImageIcon,
  X,
  Menu,
  MessageCircle,
  ShieldCheck,
  ScanLine,
  Sparkles,
} from "lucide-react";
import { useLanguage } from "@/i18n/language";
import { HeritageExperiences } from "./heritage-experiences";
import {
  scannerCopy,
  scannerResultCopy,
  scannerWikipediaCopy,
  tourismCopy,
} from "@/i18n/translations";
import {
  createDocumentImageVariant,
  createPerceptualFingerprint,
  enhanceImageBeforeUpload,
  isLikelyMonochrome,
} from "@/lib/image-enhancement";
import {
  extractScannerStory,
  hasRepeatedScannerGuideContent,
  needsOfficialArtifactTranslation,
} from "@/lib/scanner-language";

type ScanConfidence = Record<string, "high" | "medium" | "low" | "unavailable">;
type ScanDiagnostics = {
  provider?: string;
  usedFallback?: boolean;
};
type ScanVisualDescription = {
  object_type?: string;
  material?: string;
  symbols?: string[];
  style?: string;
  possible_location?: string;
  visualDescription?: string;
  identity?: string;
  identityEvidence?: string;
  possibilities?: string[];
  printedLabels?: string;
  printedTextTranslation?: string;
  visibleText?: string;
  transliteration?: string;
  translation?: string;
  signAnalysis?: string;
  interpretation?: string;
  identityEvidence?: string;
  objectOrTextPurpose?: string;
  scriptType?: string;
};
type ScanArtifactCandidate = {
  name?: string;
  museum?: string;
  objectNumber?: string;
  location?: string;
  currentLocation?: string;
  findSpot?: string;
  period?: string;
  material?: string;
  provenance?: string;
  objectType?: string;
  description?: string;
  source?: string;
  url?: string;
  similarity?: number;
};

async function blobToBase64DataUrl(blob: Blob, fallbackMime = "image/jpeg"): Promise<string> {
  if (typeof blob.arrayBuffer === "function") {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = "";
    const chunkSize = 0x8000;
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
    }
    const mime = /^image\/(?:jpeg|png|webp)$/i.test(blob.type)
      ? blob.type
      : fallbackMime;
    return `data:${mime};base64,${btoa(binary)}`;
  }
  const bytes = new Uint8Array(await new Response(blob).arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const mime = /^image\/(?:jpeg|png|webp)$/i.test(blob.type)
    ? blob.type
    : fallbackMime;
  return `data:${mime};base64,${btoa(binary)}`;
}

function formatVisualDescription(
  value: unknown,
  language: string,
  allowExactSignLabels = true,
): string {
  if (typeof value === "string") return value.trim();
  if (!value || typeof value !== "object") return "";
  const visual = value as ScanVisualDescription;
  const labels = language === "ar"
    ? {
        type: "نوع الصورة",
        material: "المادة",
        symbols: "الرموز",
        style: "الأسلوب",
        description: "الوصف البصري",
        identity: "الترشيح البصري",
        labels: "النص المطبوع",
        printedTranslation: "ترجمة النص المطبوع",
        visibleText: "العلامات المقروءة",
        transliteration: "النقل الصوتي",
        translation: "الترجمة المقترحة",
        signAnalysis: "تحليل العلامات",
        interpretation: "التفسير",
        identityEvidence: "قرينة الترشيح",
        purpose: "الغرض الظاهر",
        script: "نوع الخط",
      }
    : {
        type: "Visible type",
        material: "Material",
        symbols: "Symbols",
        style: "Style",
        description: "Visual description",
        identity: "Visual identification",
        labels: "Printed text",
        printedTranslation: "Printed text translation",
        visibleText: "Readable signs",
        transliteration: "Transliteration",
        translation: "Proposed translation",
        signAnalysis: "Sign analysis",
        interpretation: "Interpretation",
        identityEvidence: "Identification evidence",
        purpose: "Visible purpose",
        script: "Script type",
      };
  return [
    visual.object_type ? `${labels.type}: ${visual.object_type}` : "",
    visual.material ? `${labels.material}: ${visual.material}` : "",
    allowExactSignLabels && Array.isArray(visual.symbols) && visual.symbols.length
      ? `${labels.symbols}: ${visual.symbols.join("، ")}`
      : "",
    visual.style ? `${labels.style}: ${visual.style}` : "",
    visual.visualDescription ? `${labels.description}: ${visual.visualDescription}` : "",
    visual.identity ? `${labels.identity}: ${visual.identity}` : "",
    Array.isArray(visual.possibilities) && visual.possibilities.length
      ? `${labels.identity}: ${visual.possibilities.join("؛ ")}`
      : "",
    visual.scriptType ? `${labels.script}: ${visual.scriptType}` : "",
    visual.printedLabels ? `${labels.labels}: ${visual.printedLabels}` : "",
    visual.printedTextTranslation ? `${labels.printedTranslation}: ${visual.printedTextTranslation}` : "",
    visual.visibleText ? `${labels.visibleText}: ${visual.visibleText}` : "",
    visual.transliteration ? `${labels.transliteration}: ${visual.transliteration}` : "",
    visual.translation ? `${labels.translation}: ${visual.translation}` : "",
    visual.signAnalysis ? `${labels.signAnalysis}: ${visual.signAnalysis}` : "",
    visual.interpretation ? `${labels.interpretation}: ${visual.interpretation}` : "",
    visual.identityEvidence ? `${labels.identityEvidence}: ${visual.identityEvidence}` : "",
    visual.objectOrTextPurpose ? `${labels.purpose}: ${visual.objectOrTextPurpose}` : "",
  ].filter(Boolean).join("\n");
}

function formatHieroglyphReading(value: unknown, language: string): string {
  if (!value || typeof value !== "object") return "";
  const visual = value as ScanVisualDescription;
  const labels = language === "ar"
    ? {
        visibleText: "العلامات المقروءة",
        transliteration: "النقل الصوتي",
        translation: "الترجمة",
      }
    : {
        visibleText: "Readable signs",
        transliteration: "Transliteration",
        translation: "Translation",
      };
  return [
    visual.visibleText ? `${labels.visibleText}: ${visual.visibleText}` : "",
    visual.transliteration ? `${labels.transliteration}: ${visual.transliteration}` : "",
    visual.translation ? `${labels.translation}: ${visual.translation}` : "",
  ].filter(Boolean).join("\n");
}

export function TouristHome({ onStartChat }: { onStartChat: () => void }) {
  const { lang } = useLanguage();
  const c = tourismCopy[lang as keyof typeof tourismCopy] ?? tourismCopy.en;
  const homeInfoCopyMap = {
    ar: { aboutTitle: "معلومات عن الموقع", aboutDesc: "اضغط لعرض نبذة عن أثَرة", howTitle: "كيفية الاستخدام", howDesc: "اضغط لعرض خطوات استخدام الشات والماسح", welcome: "مرحبًا بيك في أثَرة", aboutHeading: "اكتشف حكاية كل أثر", aboutBody: "أثَرة دليل سياحي رقمي بيساعدك تتعرف على الآثار المصرية والكتابة الهيروغليفية والأماكن التاريخية والحكايات المرتبطة بيها. اسأل المرشد أو استخدم الماسح لتحليل صورة، مع توضيح الفرق بين المعلومات الموثقة والروايات والأساطير." },
    en: { aboutTitle: "About the website", aboutDesc: "Tap to learn about ATHARA", howTitle: "How to use", howDesc: "Tap to see how to use chat and scanner", welcome: "WELCOME TO ATHARA", aboutHeading: "Discover the story behind every artifact", aboutBody: "ATHARA is a digital heritage guide to Egyptian artifacts, hieroglyphs, historic places and their stories. Ask the guide or scan an image, with a clear distinction between documented facts, interpretations and legends." },
    fr: { aboutTitle: "À propos du site", aboutDesc: "Touchez pour découvrir ATHARA", howTitle: "Mode d’emploi", howDesc: "Touchez pour découvrir le chat et le scanner", welcome: "BIENVENUE SUR ATHARA", aboutHeading: "Découvrez l’histoire de chaque artefact", aboutBody: "ATHARA est un guide numérique du patrimoine égyptien : artefacts, hiéroglyphes, sites historiques et récits associés. Posez vos questions au guide ou analysez une image, en distinguant les faits documentés, les interprétations et les légendes." },
    es: { aboutTitle: "Acerca del sitio", aboutDesc: "Pulsa para conocer ATHARA", howTitle: "Cómo se usa", howDesc: "Pulsa para ver cómo usar el chat y el escáner", welcome: "BIENVENIDO A ATHARA", aboutHeading: "Descubre la historia detrás de cada pieza", aboutBody: "ATHARA es una guía digital del patrimonio egipcio: artefactos, jeroglíficos, lugares históricos y sus relatos. Pregunta a la guía o analiza una imagen, distinguiendo los hechos documentados, las interpretaciones y las leyendas." },
    it: { aboutTitle: "Informazioni sul sito", aboutDesc: "Tocca per conoscere ATHARA", howTitle: "Come si usa", howDesc: "Tocca per scoprire come usare chat e scanner", welcome: "BENVENUTO SU ATHARA", aboutHeading: "Scopri la storia dietro ogni reperto", aboutBody: "ATHARA è una guida digitale al patrimonio egizio: reperti, geroglifici, luoghi storici e le loro storie. Puoi chiedere alla guida o analizzare un’immagine, distinguendo i fatti documentati, le interpretazioni e le leggende." },
    de: { aboutTitle: "Über die Website", aboutDesc: "Tippe hier, um ATHARA kennenzulernen", howTitle: "So funktioniert es", howDesc: "Tippe hier für eine Anleitung zu Chat und Scanner", welcome: "WILLKOMMEN BEI ATHARA", aboutHeading: "Entdecke die Geschichte hinter jedem Artefakt", aboutBody: "ATHARA ist ein digitaler Führer zum ägyptischen Kulturerbe mit Artefakten, Hieroglyphen, historischen Orten und ihren Geschichten. Stelle dem Guide Fragen oder analysiere ein Bild – mit klarer Unterscheidung zwischen belegten Fakten, Interpretationen und Legenden." },
    ru: { aboutTitle: "О сайте", aboutDesc: "Нажмите, чтобы узнать об ATHARA", howTitle: "Как пользоваться", howDesc: "Нажмите, чтобы узнать, как пользоваться чатом и сканером", welcome: "ДОБРО ПОЖАЛОВАТЬ В ATHARA", aboutHeading: "Откройте историю каждого артефакта", aboutBody: "ATHARA — цифровой путеводитель по египетскому наследию: артефактам, иероглифам, историческим местам и связанным с ними историям. Задавайте вопросы гиду или анализируйте изображения, различая подтверждённые факты, интерпретации и легенды." },
    ja: { aboutTitle: "サイトについて", aboutDesc: "タップしてATHARAについて見る", howTitle: "使い方", howDesc: "タップしてチャットとスキャナーの使い方を見る", welcome: "ATHARAへようこそ", aboutHeading: "すべての遺物に秘められた物語を発見", aboutBody: "ATHARAは、エジプトの遺物、ヒエログリフ、史跡、それらにまつわる物語を紹介するデジタルガイドです。ガイドに質問したり、画像をスキャンしたりできます。記録された事実、解釈、伝説を明確に区別して紹介します。" },
    zh: { aboutTitle: "关于网站", aboutDesc: "点击了解 ATHARA", howTitle: "使用方法", howDesc: "点击查看聊天和扫描器的使用方法", welcome: "欢迎来到 ATHARA", aboutHeading: "探索每件文物背后的故事", aboutBody: "ATHARA 是一款埃及文化遗产数字导览，介绍埃及文物、象形文字、历史遗址及相关故事。你可以向导览助手提问或扫描图片；我们会明确区分有文献依据的事实、解释和传说。" }
  } as const;
  const homeInfoCopy = homeInfoCopyMap[lang as keyof typeof homeInfoCopyMap] ?? homeInfoCopyMap.en;
  const scanCopy = scannerCopy[lang];
  const resultCopy = scannerResultCopy[lang];
  const wikipediaUnavailableCopy = scannerWikipediaCopy[lang];
  const cameraAction =
    (
      {
        ar: "استخدم الكاميرا",
        en: "Use the camera",
        fr: "Utiliser la caméra",
        es: "Usar la cámara",
        it: "Usa la fotocamera",
        de: "Kamera verwenden",
        ru: "Использовать камеру",
        ja: "カメラを使う",
        zh: "使用相机",
      } as const
    )[lang] ?? "Use the camera";
  const [scannerOpen, setScannerOpen] = useState(false);
  const [artifactChoiceOpen, setArtifactChoiceOpen] = useState(false);
  const [scanMode, setScanMode] = useState<"objects" | "hieroglyphs">("objects");
  const [captured, setCaptured] = useState<string | null>(null);
  const [capturedImages, setCapturedImages] = useState<string[]>([]);
  const [scanResult, setScanResult] = useState<string | null>(null);
  const [scanPreview, setScanPreview] = useState<string | null>(null);
  const [scanPreviewUnavailable, setScanPreviewUnavailable] = useState(false);
  const [scanConfidence, setScanConfidence] = useState<ScanConfidence | null>(null);
  const [scanSources, setScanSources] = useState<
    Array<{ title: string; url: string; snippet?: string; source: string; trusted?: boolean }>
  >([]);
  const [scanWikipediaAvailable, setScanWikipediaAvailable] = useState<boolean | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [visionConsentRequired, setVisionConsentRequired] = useState(false);
  const [visionConsentChecked, setVisionConsentChecked] = useState(false);
  const [visionConsentSubmitting, setVisionConsentSubmitting] = useState(false);
  const [visionConsentError, setVisionConsentError] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [scanAttempt, setScanAttempt] = useState(0);
  const [openInfo, setOpenInfo] = useState<"about" | "how" | null>(null);
  const cameraCaptureInputRef = useRef<HTMLInputElement>(null);
  const scanFeedbackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!scannerOpen || !capturedImages.length) {
      setIsAnalyzing(false);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const previewController = new AbortController();
    let timedOut = false;
    const requestTimeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 60000);
    setScanResult(null);
    setScanPreview(null);
    setScanPreviewUnavailable(false);
    setScanConfidence(null);
    setScanSources([]);
    setScanWikipediaAvailable(null);
    setScanError(null);
    setIsAnalyzing(true);
    const timer = window.setTimeout(
      async () => {
        try {
          const source = new Image();
          source.decoding = "async";
          await new Promise<void>((resolve, reject) => {
            const decodeTimeout = window.setTimeout(() => {
              reject(new Error(scanCopy.analysisRequestFailed));
            }, 3000);
            source.onload = () => {
              window.clearTimeout(decodeTimeout);
              resolve();
            };
            source.onerror = () => {
              window.clearTimeout(decodeTimeout);
              reject(new Error("تعذر فتح الصورة."));
            };
            source.src = captured;
            void source.decode?.().then(() => resolve()).catch(() => {
              // The load/error handlers above remain the browser-compatible fallback.
            }).finally(() => window.clearTimeout(decodeTimeout));
          });
          const sourceWidth = source.naturalWidth;
          const sourceHeight = source.naturalHeight;
          if (!sourceWidth || !sourceHeight) throw new Error("تعذر قراءة أبعاد الصورة.");
          const visualFingerprints = await Promise.all(capturedImages.map(async (capturedImage) => {
            const fingerprintImage = new Image();
            fingerprintImage.decoding = "async";
            await new Promise<void>((resolve, reject) => {
              fingerprintImage.onload = () => resolve();
              fingerprintImage.onerror = () => reject(new Error("تعذر قراءة بصمة الصورة."));
              fingerprintImage.src = capturedImage;
            });
            const fingerprintCanvas = document.createElement("canvas");
            fingerprintCanvas.width = 64;
            fingerprintCanvas.height = 64;
            const fingerprintContext = fingerprintCanvas.getContext("2d", { willReadFrequently: true });
            if (!fingerprintContext) throw new Error("تعذر حساب بصمة الصورة.");
            fingerprintContext.drawImage(fingerprintImage, 0, 0, 64, 64);
            const fingerprintData = fingerprintContext.getImageData(0, 0, 64, 64);
            return createPerceptualFingerprint(fingerprintData.data, 64, 64);
          }));
          const scale = Math.min(1, 1800 / Math.max(sourceWidth, sourceHeight));
          const width = Math.round(sourceWidth * scale);
          const height = Math.round(sourceHeight * scale);
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const context = canvas.getContext("2d");
          if (!context) throw new Error("تعذر تجهيز الصورة للتحليل.");
          context.drawImage(source, 0, 0, width, height);
          const image = canvas.toDataURL("image/jpeg", 0.9);
          const imageData = context.getImageData(0, 0, width, height);
          const documentImage =
            scanMode === "hieroglyphs"
              ? (() => {
                  const documentCanvas = document.createElement("canvas");
                  documentCanvas.width = width;
                  documentCanvas.height = height;
                  const documentContext = documentCanvas.getContext("2d");
                  if (!documentContext) throw new Error("تعذر تجهيز نسخة قراءة النقش للتحليل.");
                  const documentData = new ImageData(
                    createDocumentImageVariant(imageData.data, width, height),
                    width,
                    height,
                  );
                  documentContext.putImageData(documentData, 0, 0);
                  return documentCanvas.toDataURL("image/png");
                })()
              : undefined;
          const enhancedImage = enhanceImageBeforeUpload(
            source,
            sourceWidth,
            sourceHeight,
            scanCopy.analysisRequestFailed,
          );
          const searchCanvas = document.createElement("canvas");
          let searchScale = Math.min(1, 1200 / Math.max(sourceWidth, sourceHeight));
          let searchImage: string | undefined;
          for (let attempt = 0; attempt < 6; attempt++) {
            searchCanvas.width = Math.max(1, Math.round(sourceWidth * searchScale));
            searchCanvas.height = Math.max(1, Math.round(sourceHeight * searchScale));
            const searchContext = searchCanvas.getContext("2d");
            if (!searchContext) break;
            searchContext.drawImage(source, 0, 0, searchCanvas.width, searchCanvas.height);
            searchImage = searchCanvas.toDataURL("image/jpeg", 0.65);
            if (searchImage.length <= 640_000) break;
            searchScale *= 0.75;
          }
          if (searchImage && searchImage.length > 640_000) searchImage = undefined;
          // Keep small, supported original uploads intact for exact museum-image
          // fingerprint checks; the canvas copies below remain optimized for AI.
          const originalImage = captured && captured.length <= 700_000 &&
            /^data:image\/(jpeg|png|webp);base64,/i.test(captured)
            ? captured
            : undefined;
          const scanRequestBody = {
            image,
            images: capturedImages,
            visualFingerprints,
            ...(originalImage ? { originalImage } : {}),
            ...(searchImage ? { searchImage } : {}),
            enhancedImage,
            ...(documentImage ? { documentImage } : {}),
            language: lang,
            mode: scanMode,
          };
          let previewTimedOut = false;
          const previewTimeout = window.setTimeout(() => {
            previewTimedOut = true;
            previewController.abort();
          }, 2000);
          try {
            const previewResponse = await fetch("/api/scan", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ ...scanRequestBody, preview: true }),
              signal: previewController.signal,
            });
            const previewData = await previewResponse.json().catch(() => null) as {
              previewAvailable?: boolean;
              visualDescription?: string;
            } | null;
            if (
              previewResponse.ok &&
              previewData?.previewAvailable === true &&
              previewData.visualDescription?.trim()
            ) {
              if (!cancelled) {
                setScanPreview(previewData.visualDescription.trim());
                setScanPreviewUnavailable(false);
                setScanResult(previewData.visualDescription.trim());
                setIsAnalyzing(false);
              }
            } else if (!cancelled) {
              setScanPreviewUnavailable(true);
            }
          } catch (error) {
            if (!cancelled) {
              setScanPreviewUnavailable(true);
              if (
                !previewTimedOut &&
                !(error instanceof DOMException && error.name === "AbortError")
              ) {
                console.warn("[Image scanner] Quick preview request failed", {
                  reason: error instanceof Error ? error.message : "unknown",
                });
              }
            }
          } finally {
            window.clearTimeout(previewTimeout);
          }
          if (cancelled) return;
          const response = await fetch("/api/scan", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(scanRequestBody),
            signal: controller.signal,
          });
          const data = (await response.json().catch(() => null)) as {
            ok?: boolean;
            analysis?: string;
            error?: string;
            detail?: string;
            sources?: Array<{
              title: string;
              url: string;
              snippet?: string;
              source: string;
              trusted?: boolean;
            }>;
            confidenceByField?: ScanConfidence;
            hieroglyphsNeedCloseup?: boolean;
            wikipediaAvailable?: boolean;
            licenseAgreementRequired?: boolean;
            visionDiagnostics?: ScanDiagnostics;
            reverseImageSearchStatus?: "unavailable" | "no_match" | "failed" | "match";
            visualDescription?: ScanVisualDescription;
            visualHypotheses?: string[];
            visualMatchMethod?: string;
            matchedArtifact?: ScanArtifactCandidate | null;
            matchedArtifacts?: ScanArtifactCandidate[];
            candidates?: ScanArtifactCandidate[];
            identificationStatus?: "confirmed" | "probable" | "unverified";
            sourceStory?: string;
            localizedDescription?: string;
            researchCandidate?: {
              name?: string;
              museum?: string;
              location?: string;
              period?: string;
              description?: string;
              source?: string;
              url?: string;
              similarity?: number | null;
              visuallyMatched?: boolean;
              sourceBacked?: boolean;
              status?: string;
            } | null;
          } | null;
          if (!response.ok || !data || data.ok === false) {
            throw new Error(
              data?.error?.trim() || data?.detail?.trim() || scanCopy.analysisRequestFailed,
            );
          }
          const sourceAnalysis = data.analysis || "";
          const providerUnavailable =
            /تعذر تحليلها الآن|تعذر تحليلها|daily quota|quota exhausted|rate.?limit|الحصص اليومية|حدود الاستخدام|No vision engine completed/i.test(
              sourceAnalysis,
            );
          const specialistFallback = [
            formatVisualDescription(
              data.visualDescription,
              lang,
              scanMode !== "hieroglyphs" ||
                data.identificationStatus === "confirmed" ||
                data.identificationStatus === "probable",
            ),
            ...(typeof data.visualDescription === "object"
              ? []
              : sourceAnalysis
                .split(/\n{2,}/)
                .flatMap((part) => {
                const description = part.match(/(?:الوصف|Description)\s*[:：]\s*([\s\S]+)/i)?.[1]?.trim();
                if (description) return [description];
                if (/^1\.?\s*(?:ما الذي نراه|What are we seeing)/i.test(part.trim())) {
                  const seeing = part.replace(/^1\.?\s*(?:ما الذي نراه|What are we seeing)\s*[:：]?\s*/i, "").trim();
                  if (/أوزير|حورمحب|Osiris|Horemheb|مقبرة|tomb|نفر/i.test(seeing)) return [seeing];
                }
                if (/^1\.?\s*(ما الذي نراه|What are we seeing)/i.test(part.trim())) {
                  return [part.replace(/^1\.?\s*(?:ما الذي نراه|What are we seeing)\s*[:：]?\s*/i, "").trim()];
                }
                if (/^(?:العلامات المقروءة|Visible text|النص الظاهر|ترجمة النص)/i.test(part.trim())) {
                  return [part.trim()];
                }
                if (/^4\.?\s*(أهم ما يميزها|What makes it special)/i.test(part.trim())) {
                  return [part.replace(/^4\.?\s*(?:أهم ما يميزها|What makes it special)\s*[:：]?\s*/i, "").trim()];
                }
                return [];
              })
              .filter(Boolean)),
          ].filter(Boolean).join("\n\n").trim();
          const hasSupportedVisualCandidate =
            scanMode === "objects" &&
            data.identificationStatus === "unverified" &&
            Array.isArray(data.visualHypotheses) &&
            data.visualHypotheses.some((candidate) =>
              typeof candidate === "string" &&
              candidate.trim() &&
              sourceAnalysis.toLocaleLowerCase().includes(candidate.trim().toLocaleLowerCase()),
            );
          const visualReading = data.visualDescription &&
            typeof data.visualDescription === "object"
            ? data.visualDescription as ScanVisualDescription
            : null;
          const hasHieroglyphIdentityAttempt =
            scanMode === "hieroglyphs" &&
            Boolean(visualReading?.interpretation?.trim());
          let analysis = sourceAnalysis;
          let localizedOfficialGuide = data.localizedDescription?.trim() || "";
          let translationUnavailable = false;
          const matchedArtifact = data.matchedArtifact;
          const trustedMatchSource = matchedArtifact?.url
            ? data.sources?.find((source) => source.trusted && source.url === matchedArtifact.url)
            : undefined;
          const officialDescription = (
            trustedMatchSource?.snippet ||
            matchedArtifact?.description ||
            data.sourceStory ||
            ""
          ).trim();
          const shouldGenerateArtifactGuide =
            lang !== "ar" &&
            !localizedOfficialGuide &&
            (data.identificationStatus === "confirmed" ||
              data.identificationStatus === "probable") &&
            Boolean(matchedArtifact?.name) &&
            Boolean(matchedArtifact?.url) &&
            Boolean(trustedMatchSource) &&
            Boolean(officialDescription);
          if (shouldGenerateArtifactGuide) {
            try {
              const guideResponse = await fetch("/api/guide", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  artifact: matchedArtifact.name,
                  language: lang,
                  mode: "story",
                  reference: officialDescription,
                  question:
                    lang === "ar"
                      ? "اكتب تلخيصًا عربيًا مباشرًا للمصدر فقط من دون إضافة أي معلومة غير واردة فيه. استخدم 3 إلى 5 جمل، واذكر اسم الشخصية أو الإلهة ودورها والحقبة فقط إذا وردت صراحة في المرجع. لا تكرر الجمل، ولا تخترع أحداثًا أو تواريخ أو عادات."
                      : "Write a concise, visitor-friendly summary using only facts stated in the reference. Use 3 to 5 sentences, mention the person or deity, role, and period only when explicitly stated. Do not repeat sentences or invent events, dates, or traditions.",
                }),
                signal: controller.signal,
              });
              const guideData = await guideResponse.json() as { answer?: unknown };
              if (!guideResponse.ok || typeof guideData.answer !== "string" || !guideData.answer.trim()) {
                throw new Error(`Artifact guide translation failed with HTTP ${guideResponse.status}.`);
              }
              const guideAnswer = guideData.answer.trim();
              if (
                guideAnswer.length < 80 ||
                hasRepeatedScannerGuideContent(guideAnswer)
              ) {
                throw new Error("Artifact guide response was incomplete or repetitive.");
              }
              localizedOfficialGuide = guideAnswer;
            } catch (error) {
              if (controller.signal.aborted) throw error;
              console.warn("[Image scanner] Official artifact guide translation failed", {
                reason: error instanceof Error ? error.message : "unknown",
              });
              translationUnavailable = true;
            }
          }
          if (scanMode === "objects") {
            const candidates = Array.isArray(data.candidates) ? data.candidates : [];
            const bestVisualCandidate = candidates
              .filter((candidate) =>
                Boolean(candidate.name) &&
                typeof candidate.similarity === "number" &&
                Number.isFinite(candidate.similarity),
              )
              .sort((left, right) => (right.similarity ?? -1) - (left.similarity ?? -1))[0];
            // Use the structured artifact record first. A ranked visual candidate is
            // shown only when the scanner itself marked the identification as probable.
            const artifact = data.matchedArtifact ||
              (data.identificationStatus === "probable" ? bestVisualCandidate : null);
            const isIdentified = data.identificationStatus === "confirmed" ||
              data.identificationStatus === "probable";
            const artifactSource = artifact?.url
              ? data.sources?.find((source) => source.trusted && source.url === artifact.url)
              : undefined;

            if (isIdentified && artifact?.name && artifactSource) {
              const storySource = localizedOfficialGuide ||
                (shouldGenerateArtifactGuide
                  ? officialDescription
                  : (data.sourceStory || artifact.description || artifactSource.snippet || ""));
              const story = storySource
                .replace(/https?:\/\/\S+/g, "")
                .replace(/^(?:قصتها|القصة|من وصف المصدر|Story|Description|From the source description)\s*[:：-]\s*/i, "")
                .replace(/\n{3,}/g, "\n\n")
                .trim()
                .slice(0, 1800);
              const location = artifact.location || artifact.currentLocation || artifact.museum;
              const completeIdentification = Boolean(
                artifact.name &&
                location &&
                story &&
                artifactSource.url &&
                artifactSource.trusted &&
                (!needsOfficialArtifactTranslation(artifactSource.url, lang) ||
                  Boolean(localizedOfficialGuide)),
              );
              const placeConfidence = data.confidenceByField?.["place"];
              const periodConfidence = data.confidenceByField?.["period"];
              const additionalArtifacts = (data.matchedArtifacts || [])
                .filter((item) =>
                  item.name &&
                  item.url &&
                  item.name !== artifact.name,
                )
                .slice(0, 2);
              const confirmedByVisualFingerprint =
                data.visualMatchMethod?.includes("Perceptual official catalog fingerprint") === true;
              analysis = completeIdentification ? [
                data.identificationStatus === "probable" && !confirmedByVisualFingerprint
                  ? resultCopy.probableStatus
                  : resultCopy.confirmedStatus,
                `${resultCopy.nameLabel}: ${artifact.name}`,
                location && (placeConfidence === "high" || placeConfidence === "medium")
                  ? `${resultCopy.locationLabel}: ${location}`
                  : "",
                artifact.period && (periodConfidence === "high" || periodConfidence === "medium")
                  ? `${resultCopy.periodLabel}: ${artifact.period}`
                  : "",
                story ? `${resultCopy.storyLabel}: ${story}` : extractScannerStory(sourceAnalysis),
                additionalArtifacts.length
                  ? `${resultCopy.visualCandidates}: ${additionalArtifacts
                      .map((item) => `${item.name}${item.location ? ` — ${item.location}` : ""}`)
                      .join("؛ ")}`
                  : "",
              ].filter(Boolean).join("\n\n") : [
                specialistFallback,
                resultCopy.visualOnlyLabel,
              ].filter(Boolean).join("\n\n");
            } else if (providerUnavailable || hasSupportedVisualCandidate) {
              analysis = sourceAnalysis || specialistFallback || resultCopy.visualReadingUnavailable;
            } else {
              const lead = data.researchCandidate;
              const leadSource = lead?.url
                ? data.sources?.find((source) => source.trusted && source.url === lead.url)
                : undefined;
              const genericMuseumLead =
                /^(?:المتحف|متحف)\s+(?:المصري|القومي|الإسلامي|القبطي)\b|museum\b/i.test(lead?.name || "");
              const verifiedLeadStory = lead?.description || leadSource?.snippet || "";
              const sourceBackedLead = Boolean(
                lead?.name &&
                !genericMuseumLead &&
                lead.sourceBacked === true &&
                leadSource &&
                verifiedLeadStory.trim(),
              );
              const leadStory = (sourceBackedLead ? verifiedLeadStory : "")
                .replace(/https?:\/\/\S+/g, "")
                .replace(/\n{3,}/g, "\n\n")
                .trim()
                .slice(0, 1200);
              const storyParagraph = sourceBackedLead && leadStory
                ? `${resultCopy.storyLabel}: ${leadStory}`
                : leadStory;
              analysis = [
                sourceBackedLead ? scanCopy.approximateCandidate : "",
                sourceBackedLead ? `${resultCopy.nameLabel}: ${lead?.name || ""}` : "",
                sourceBackedLead && lead?.location
                  ? `${resultCopy.locationLabel}: ${lead.location}`
                  : "",
                sourceBackedLead && lead?.period
                  ? `${resultCopy.periodLabel}: ${lead.period}`
                  : "",
                storyParagraph || specialistFallback,
                sourceBackedLead ? scanCopy.candidateNotMatched : "",
              ].filter(Boolean).join("\n\n");
              if (!sourceBackedLead && specialistFallback) {
                analysis = [specialistFallback, resultCopy.visualOnlyLabel].filter(Boolean).join("\n\n");
              } else if (!sourceBackedLead && !specialistFallback) {
                analysis = [resultCopy.visualReadingUnavailable, resultCopy.visualOnlyLabel].filter(Boolean).join("\n\n");
              }
            }
            if (
              data.identificationStatus === "unverified" &&
              !providerUnavailable &&
              !hasSupportedVisualCandidate &&
              analysis.includes(resultCopy.visualOnlyLabel) &&
              (specialistFallback ||
                /الوصف|ما الذي نراه|Description|What are we seeing/i.test(sourceAnalysis))
            ) {
              analysis = [analysis, resultCopy.visualOnlyRecoveryTip].filter(Boolean).join("\n\n");
            }
            if (translationUnavailable) {
              analysis = [analysis, resultCopy.translationUnavailable].filter(Boolean).join("\n\n");
            }
          } else if (scanMode === "hieroglyphs") {
            const reference = data.matchedArtifact;
            const referenceSource = reference?.url
              ? data.sources?.find((source) => source.trusted && source.url === reference.url)
              : undefined;
            const referenceIsSupported = Boolean(
              reference?.name &&
              referenceSource &&
              (data.identificationStatus === "confirmed" || data.identificationStatus === "probable"),
            );
            const location = reference?.location || reference?.currentLocation || reference?.museum;
            const referenceStory = referenceIsSupported
              ? (localizedOfficialGuide ||
                  data.sourceStory ||
                  reference?.description ||
                  referenceSource?.snippet ||
                  "").trim()
              : "";
            const readingSummary = formatHieroglyphReading(data.visualDescription, lang);
            const completeReference = Boolean(
              reference?.name &&
              location &&
              referenceStory &&
              referenceSource?.url &&
              referenceSource.trusted &&
              (!needsOfficialArtifactTranslation(referenceSource.url, lang) ||
                Boolean(localizedOfficialGuide)),
            );
            analysis = [
              completeReference ? `${resultCopy.nameLabel}: ${reference?.name}` : "",
              completeReference &&
                location &&
                (data.confidenceByField?.["place"] === "high" || data.confidenceByField?.["place"] === "medium")
                ? `${resultCopy.locationLabel}: ${location}`
                : "",
              completeReference &&
                reference?.period &&
                (data.confidenceByField?.["period"] === "high" || data.confidenceByField?.["period"] === "medium")
                ? `${resultCopy.periodLabel}: ${reference.period}`
                : "",
              completeReference && referenceStory
                ? `${resultCopy.storyLabel}: ${extractScannerStory(referenceStory) || referenceStory}`
                : "",
              readingSummary
                ? `${resultCopy.inscriptionLabel}: ${readingSummary}`
                : "",
              completeReference ? "" : (
                providerUnavailable || hasHieroglyphIdentityAttempt
                  ? sourceAnalysis || specialistFallback
                  : readingSummary
                  ? ""
                  : specialistFallback
                  ? `${specialistFallback}\n\n${resultCopy.visualOnlyLabel}`
                  : `${resultCopy.visualReadingUnavailable}\n\n${resultCopy.visualOnlyLabel}`
              ),
            ].filter(Boolean).join("\n\n");
          }
          if (scanMode === "hieroglyphs" &&
            data.identificationStatus === "probable" &&
            data.matchedArtifact?.url &&
            data.sources?.some((source) =>
              source.trusted && source.url === data.matchedArtifact?.url,
            )) {
            analysis = [resultCopy.probableStatus, analysis].filter(Boolean).join("\n\n");
          } else if (scanMode === "hieroglyphs" &&
            data.identificationStatus === "confirmed" &&
            data.matchedArtifact?.url &&
            data.sources?.some((source) =>
              source.trusted && source.url === data.matchedArtifact?.url,
            )) {
            analysis = [resultCopy.confirmedStatus, analysis].filter(Boolean).join("\n\n");
          }
          if (scanMode === "hieroglyphs" && data.hieroglyphsNeedCloseup) {
            analysis = [analysis, resultCopy.hieroglyphsCloseupTip].filter(Boolean).join("\n\n");
          }

          if (!cancelled) {
            const uniqueParagraphs = [...new Set(
              analysis.split(/\n{2,}/).map((part) => part.trim()).filter(Boolean),
            )];
            setScanResult(uniqueParagraphs.join("\n\n"));
            setScanPreview(null);
            setScanPreviewUnavailable(false);
            setScanSources(
              Array.isArray(data.sources)
                ? data.sources.filter((source) => source.trusted === true)
                : [],
            );
            setScanConfidence(data.confidenceByField ?? null);
            setScanWikipediaAvailable(data.wikipediaAvailable ?? null);
            setVisionConsentRequired(data.licenseAgreementRequired === true);
            setVisionConsentChecked(false);
            setVisionConsentError("");
          }
        } catch (error) {
          if (!cancelled) {
            if (timedOut) {
              setScanError("");
              setScanResult(null);
              setScanPreviewUnavailable(false);
              setIsAnalyzing(false);
            } else if (!(error instanceof DOMException && error.name === "AbortError")) {
              setScanError(
                error instanceof Error ? error.message : "حصلت مشكلة أثناء تحليل الصورة.",
              );
            }
          }
        } finally {
          window.clearTimeout(requestTimeout);
          if (!cancelled) setIsAnalyzing(false);
        }
      },
      250,
    );
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.clearTimeout(requestTimeout);
      controller.abort();
      previewController.abort();
    };
  }, [scannerOpen, captured, capturedImages, scanMode, lang, scanAttempt, resultCopy, scanCopy]);

  useEffect(() => {
    if (!scannerOpen || (!scanResult && !scanError && !isAnalyzing)) return;
    const feedback = scanFeedbackRef.current;
    if (typeof feedback?.scrollIntoView === "function") {
      feedback.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [scannerOpen, isAnalyzing, scanError, scanResult]);

  const acceptVisionLicense = async () => {
    if (!visionConsentChecked || visionConsentSubmitting) {
      setVisionConsentError(scanCopy.licenseConfirmationRequired);
      return;
    }

    setVisionConsentSubmitting(true);
    setVisionConsentError("");
    try {
      const response = await fetch("/api/vision-consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ confirmed: true }),
      });
      const result = await response.json().catch(() => null) as { accepted?: boolean } | null;
      if (!response.ok || result?.accepted !== true) {
        throw new Error("Vision model consent request failed.");
      }

      setVisionConsentRequired(false);
      setScanResult(null);
      setScanPreview(null);
      setScanPreviewUnavailable(false);
      setScanSources([]);
      setScanError(null);
      setScanAttempt((current) => current + 1);
    } catch {
      setVisionConsentError(scanCopy.licenseAcceptError);
    } finally {
      setVisionConsentSubmitting(false);
    }
  };

  const handleImageFiles = async (selectedFiles: FileList | null, input?: HTMLInputElement) => {
    const resetInput = () => {
      if (input) input.value = "";
    };
    const files = Array.from(selectedFiles || []).slice(0, 4);
    if (!files.length) {
      resetInput();
      return;
    }
    if (files.some((file) => file.type && !file.type.startsWith("image/"))) {
      resetInput();
      setScanError(
        lang === "ar"
          ? "الملف ده مش صورة. اختاري صورة من ألبوم الصور أو الملفات."
          : "This file is not an image. Choose a photo.",
      );
      return;
    }
    if (files.some((file) => file.size > 20 * 1024 * 1024)) {
      resetInput();
      setScanError(
        lang === "ar"
          ? "حجم الصورة أكبر من 20 ميجابايت. اختاري صورة أصغر."
          : "The image is larger than 20 MB. Choose a smaller photo.",
      );
      return;
    }
    setCaptured(null);
    setCapturedImages([]);
    setScanResult(null);
    setScanPreview(null);
    setScanPreviewUnavailable(false);
    setScanSources([]);
    setScanError(null);
    setIsAnalyzing(false);
    try {
      const dataUrls = await Promise.all(files.map(async (selectedFile) => {
        if (/^image\/(jpeg|png|webp)$/i.test(selectedFile.type)) {
          return blobToBase64DataUrl(selectedFile);
        }
        if (
          typeof createImageBitmap === "function" &&
          /(?:heic|heif|avif)$/i.test(selectedFile.type || selectedFile.name)
        ) {
          try {
            const bitmap = await createImageBitmap(selectedFile);
            const canvas = document.createElement("canvas");
            const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
            canvas.width = Math.max(1, Math.round(bitmap.width * scale));
            canvas.height = Math.max(1, Math.round(bitmap.height * scale));
            const context = canvas.getContext("2d");
            if (!context) throw new Error("تعذر تجهيز صورة الهاتف للتحليل.");
            context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            bitmap.close();
            return canvas.toDataURL("image/jpeg", 0.92);
          } catch {
            // Safari/Chrome may not expose a decodable HEIC bitmap. Fall through
            // to the browser Image/canvas path below before reporting an error.
          }
        }
        const imageUrl = URL.createObjectURL(selectedFile);
        const image = await new Promise<HTMLImageElement>((resolve, reject) => {
          const loadedImage = new Image();
          loadedImage.onload = () => resolve(loadedImage);
          loadedImage.onerror = () => reject(new Error("تعذر فتح الصورة."));
          loadedImage.src = imageUrl;
        });
        URL.revokeObjectURL(imageUrl);
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("تعذر تجهيز الصورة للتحليل.");
        context.drawImage(image, 0, 0);
        return canvas.toDataURL("image/jpeg", 0.92);
      }));
      resetInput();
      setCaptured(dataUrls[0] || null);
      setCapturedImages(dataUrls);
    } catch (error) {
      resetInput();
      setScanError(error instanceof Error ? error.message : scanCopy.analysisRequestFailed);
    }
  };

  useEffect(() => {
    if (!captured?.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(captured);
  }, [captured]);

  const closeScanner = () => {
    setScannerOpen(false);
    setCaptured(null);
    setCapturedImages([]);
    setScanPreview(null);
    setScanPreviewUnavailable(false);
  };

  const categories = [
    { id: "artifacts", icon: Landmark, title: c.artifacts, desc: c.artifactsDesc, symbol: "𓂀" },
    {
      id: "hieroglyphs",
      icon: ScanLine,
      title: c.hieroglyphs,
      desc: c.hieroglyphsDesc,
      symbol: "𓋹",
    },
  ];
  return (
    <>
      <link rel="preload" as="image" href="https://www.ansa.it/webimages/news_base/2025/6/14/1ab3286f8d80d2a4527088c1c40ae267.jpg" fetchPriority="high" />
      <link rel="preload" as="image" href="https://static.wixstatic.com/media/8a573e_d67f6bd991dc474991dd41b038075fad~mv2.png/v1/fill/w_980%2Ch_1307%2Cal_c%2Cq_90%2Cusm_0.66_1.00_0.01%2Cenc_avif%2Cquality_auto/8a573e_d67f6bd991dc474991dd41b038075fad~mv2.png" fetchPriority="high" />
      <div className="egypt-app min-h-screen" dir={lang === "ar" ? "rtl" : "ltr"}>
      <header className="egypt-header">
        <a href="/" className="egypt-brand" aria-label={c.home}>
          <span className="egypt-brand-mark">𓂀</span>
          <span>
            <strong>{lang === "ar" ? "أثَرة" : "ATHARA"}</strong>
            <small>{c.brandSub}</small>
          </span>
        </a>
        <nav className="hidden md:flex items-center gap-7">
          <a className="egypt-nav-chat" href="#discover">
            {lang === "ar" ? "ابدأ الاستكشاف" : "Explore"}
          </a>
        </nav>
        <div className="egypt-header-actions">
          <button className="md:hidden egypt-menu" aria-label={c.menu}>
            <Menu />
          </button>
        </div>
      </header>

      <main>
        <section
          className={`egypt-quick-start${openInfo ? " has-open-info" : ""}`}
          aria-label={lang === "ar" ? "ابدأ من هنا" : "Start here"}
        >
          <button
            type="button"
            className={`egypt-quick-card egypt-quick-about ${openInfo === "about" ? "is-active" : ""}`}
            aria-expanded={openInfo === "about"}
            aria-controls="about"
            onClick={() => {
              setOpenInfo(openInfo === "about" ? null : "about");
            }}
          >
            <span className="egypt-quick-symbol">𓂀</span>
            <span className="egypt-quick-copy">
              <strong>{homeInfoCopy.aboutTitle}</strong>
              <small>
                {homeInfoCopy.aboutDesc}
              </small>
            </span>
            <span className="egypt-quick-arrow">{openInfo === "about" ? "−" : "+"}</span>
          </button>
          <button
            type="button"
            className={`egypt-quick-card egypt-quick-how ${openInfo === "how" ? "is-active" : ""}`}
            aria-expanded={openInfo === "how"}
            aria-controls="how"
            onClick={() => {
              setOpenInfo(openInfo === "how" ? null : "how");
            }}
          >
            <span className="egypt-quick-symbol">𓏏</span>
            <span className="egypt-quick-copy">
              <strong>{homeInfoCopy.howTitle}</strong>
              <small>
                {homeInfoCopy.howDesc}
              </small>
            </span>
            <span className="egypt-quick-arrow">{openInfo === "how" ? "−" : "+"}</span>
          </button>
        </section>
        {openInfo === "how" && (
          <section id="how" className="egypt-how">
            <div>
              <span>{c.howLabel}</span>
              <h2>{c.howTitle}</h2>
            </div>
            <div className="egypt-how-steps">
              <article>
                <b>01</b>
                <strong>{c.stepOne}</strong>
                <p>{c.stepOneText}</p>
              </article>
              <article>
                <b>02</b>
                <strong>{c.stepTwo}</strong>
                <p>{c.stepTwoText}</p>
              </article>
              <article>
                <b>03</b>
                <strong>{c.stepThree}</strong>
                <p>{c.stepThreeText}</p>
              </article>
            </div>
          </section>
        )}
        {openInfo === "about" && (
          <section id="about" className="egypt-about-section">
            <span className="egypt-eyebrow">
              {homeInfoCopy.welcome}
            </span>
            <h1>
              {homeInfoCopy.aboutHeading}
            </h1>
            <p>
              {homeInfoCopy.aboutBody}
            </p>
          </section>
        )}

        <section id="discover" className="egypt-section">
          <div className="egypt-section-heading">
            <span className="egypt-discover-label">{c.discoverLabel}</span>
            <h2>{c.discoverTitle}</h2>
            <p>{c.discoverText}</p>
          </div>
          <div className="egypt-category-grid">
            {categories.map(({ id, icon: Icon, title, desc, symbol }) => (
              <button
                className={`egypt-category-card egypt-category-${id}`}
                key={title}
                onClick={() => {
                  if (id === "artifacts" || id === "hieroglyphs") {
                    setScanMode(id === "hieroglyphs" ? "hieroglyphs" : "objects");
                    setArtifactChoiceOpen(true);
                  } else onStartChat();
                }}
              >
                <span className="egypt-card-symbol">{symbol}</span>
                <span className="egypt-card-icon">
                  <Icon size={19} />
                </span>
                <strong>{title}</strong>
                <small>{desc}</small>
                <span className="egypt-card-arrow">←</span>
              </button>
            ))}
          </div>
          <HeritageExperiences />
        </section>
      </main>

      <footer className="egypt-footer">
        <span>𓂀</span>
        <strong>{lang === "ar" ? "أثَرة" : "ATHARA"}</strong>
        <p>{c.footerText}</p>
        <button onClick={onStartChat}>
          <MessageCircle size={16} />
          {lang === "ar" ? "اسأل المرشد" : "Ask the guide"}
        </button>
      </footer>

      {artifactChoiceOpen && (
        <div
          className="egypt-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={lang === "ar" ? "اختار طريقة الاستكشاف" : "Choose how to explore"}
        >
          <div className="egypt-scanner-modal">
            <div className="egypt-modal-head">
              <div>
                <span>{lang === "ar" ? "ابدأ من هنا" : "START HERE"}</span>
                <h2>
                  {lang === "ar"
                    ? scanMode === "hieroglyphs"
                      ? "تحب تعمل إيه في الكتابة الهيروغليفية؟"
                      : "تحب تعمل إيه في الآثار؟"
                    : scanMode === "hieroglyphs"
                      ? "How would you like to explore hieroglyphs?"
                      : "How would you like to explore artifacts?"}
                </h2>
              </div>
              <button onClick={() => setArtifactChoiceOpen(false)} aria-label={c.close}>
                <X />
              </button>
            </div>
            <div className="egypt-category-grid">
              <button
                className="egypt-category-card"
                onClick={() => {
                  setArtifactChoiceOpen(false);
                  onStartChat();
                }}
              >
                <span className="egypt-card-symbol">𓋹</span>
                <span className="egypt-card-icon">
                  <MessageCircle size={19} />
                </span>
                <strong>{lang === "ar" ? "الشات" : "Chat"}</strong>
                <small>
                  {lang === "ar"
                    ? scanMode === "hieroglyphs"
                      ? "اسأل المرشد عن العلامات ومعاني الكتابة القديمة"
                      : "اسأل المرشد عن أي أثر أو معلومة تاريخية"
                    : scanMode === "hieroglyphs"
                      ? "Ask about ancient signs and writing"
                      : "Ask the guide about artifacts and history"}
                </small>
                <span className="egypt-card-arrow">←</span>
              </button>
              <button
                className="egypt-category-card"
                onClick={() => {
                  setArtifactChoiceOpen(false);
                  setCaptured(null);
                  setCapturedImages([]);
                  setScanResult(null);
                  setScanPreview(null);
                  setScanPreviewUnavailable(false);
                  setScanSources([]);
                  setScanError(null);
                  setScannerOpen(true);
                }}
              >
                <span className="egypt-card-symbol">{scanMode === "hieroglyphs" ? "𓋹" : "𓁟"}</span>
                <span className="egypt-card-icon">
                  <ScanLine size={19} />
                </span>
                <strong>{lang === "ar" ? "الماسح الضوئي" : "Scanner"}</strong>
                <small>
                  {lang === "ar"
                    ? scanMode === "hieroglyphs"
                      ? "صوّر النقش عشان أثَرة يحلل العلامات الظاهرة"
                      : "صوّر القطعة الأثرية عشان أثَرة يحللها"
                    : scanMode === "hieroglyphs"
                      ? "Photograph an inscription for ATHARA to analyze"
                      : "Photograph an artifact for ATHARA to analyze"}
                </small>
                <span className="egypt-card-arrow">←</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {scannerOpen && (
        <div
          className="egypt-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={c.cameraTitle}
        >
          <div className="egypt-scanner-modal">
            <div className="egypt-modal-head">
              <div>
                <span>{c.scannerEyebrow}</span>
                <h2>
                  {scanMode === "objects"
                    ? lang === "ar"
                      ? "ماسح الآثار"
                      : "Artifact scanner"
                    : lang === "ar"
                      ? "ماسح الكتابة الهيروغليفية"
                      : "Hieroglyphic scanner"}
                </h2>
              </div>
              <button onClick={closeScanner} aria-label={c.close}>
                <X />
              </button>
            </div>
            <div className="egypt-camera-view">
              {captured ? (
                <img src={captured} alt={c.capturedImage} />
              ) : (
                <div className="egypt-camera-fallback">
                  <Camera size={38} />
                  <b>{c.cameraTitle}</b>
                  <p>
                    {lang === "ar"
                      ? "اضغطي للسماح للمتصفح بفتح الكاميرا، أو ارفعي صورة محفوظة."
                      : "Tap to allow the browser to open the camera, or upload a saved image."}
                  </p>
                  <button
                    type="button"
                    className="egypt-outline-button"
                    onClick={() => cameraCaptureInputRef.current?.click()}
                  >
                    {c.openCamera}
                  </button>
                </div>
              )}
            </div>
            {!captured && (
              <p className="egypt-camera-tip">
                {scanMode === "objects"
                  ? lang === "ar"
                    ? "ينفع تصوّر القطعة بالكاميرا أو ترفع صورة محفوظة، حتى لو صورة أبيض وأسود من كتاب. أثَرة هتحللها بنفس الطريقة."
                    : "Capture the object or upload a saved image, including a black-and-white book photo. ATHARA analyzes them the same way."
                  : lang === "ar"
                    ? "ينفع تصوّر النقش أو ترفع صورة محفوظة ليه، حتى لو من كتاب أو أبيض وأسود."
                    : "Capture the inscription or upload a saved image, including a black-and-white book photo."}
              </p>
            )}
            {isAnalyzing && (
              <div ref={scanFeedbackRef} className="egypt-scan-notice">
                <Sparkles size={18} />
                <p>
                  {lang === "ar"
                    ? "جاري تحليل الصورة تلقائيًا..."
                    : "Analyzing the image automatically..."}
                </p>
              </div>
            )}
            {scanError && (
              <div ref={scanFeedbackRef} className="egypt-scan-notice">
                <ShieldCheck size={18} />
                <p>{scanError}</p>
                <button
                  className="egypt-outline-button"
                  onClick={() => {
                    setScanError(null);
                    setScanAttempt((value) => value + 1);
                  }}
                >
                  {" "}
                  {lang === "ar" ? "حاول تاني" : "Try again"}
                </button>
              </div>
            )}
            {scanResult && (
              <div ref={scanFeedbackRef} className="egypt-scan-notice egypt-scan-result">
                <ShieldCheck size={18} />
                <div>
                  <strong>{resultCopy.title}</strong>
                  <div className="mt-3 space-y-3 text-sm leading-7">
                    {scanResult.split(/\n{2,}/).map((paragraph, index) => {
                      const separator = paragraph.indexOf(": ");
                      return (
                        <p key={index}>
                          {separator > 0 ? (
                            <>
                              <strong>{paragraph.slice(0, separator + 1)}</strong>
                              {paragraph.slice(separator + 1)}
                            </>
                          ) : paragraph}
                        </p>
                      );
                    })}
                  </div>
                  {visionConsentRequired && (
                    <div className="mt-4 space-y-3 border-t border-current/20 pt-4">
                      <h3 className="font-bold">{scanCopy.licenseTitle}</h3>
                      <p className="text-sm">{scanCopy.licenseDescription}</p>
                      <div className="flex flex-wrap gap-4 text-sm">
                        <a
                          href="https://github.com/meta-llama/llama-models/blob/main/models/llama3_2/LICENSE"
                          target="_blank"
                          rel="noreferrer"
                          className="underline font-medium"
                        >
                          {scanCopy.licenseLink}
                        </a>
                        <a
                          href="https://www.llama.com/llama3_2/use-policy/"
                          target="_blank"
                          rel="noreferrer"
                          className="underline font-medium"
                        >
                          {scanCopy.acceptableUseLink}
                        </a>
                      </div>
                      <label className="flex items-start gap-3 text-sm leading-6">
                        <input
                          type="checkbox"
                          checked={visionConsentChecked}
                          onChange={(event) => {
                            setVisionConsentChecked(event.target.checked);
                            setVisionConsentError("");
                          }}
                          className="mt-1 h-5 w-5 shrink-0 accent-primary"
                        />
                        <span>{scanCopy.licenseConfirmation}</span>
                      </label>
                      {visionConsentError && (
                        <p role="alert" className="text-sm text-destructive">
                          {visionConsentError}
                        </p>
                      )}
                      <button
                        type="button"
                        className="egypt-gold-button"
                        disabled={!visionConsentChecked || visionConsentSubmitting}
                        onClick={() => void acceptVisionLicense()}
                      >
                        {visionConsentSubmitting
                          ? scanCopy.licenseAccepting
                          : scanCopy.licenseAcceptButton}
                      </button>
                    </div>
                  )}
                  {scanSources.length > 0 && (
                    <div className="mt-4 border-t border-current/15 pt-3">
                      <h3 className="font-semibold">{resultCopy.showReferences}</h3>
                      <ul className="mt-2 space-y-1">
                        {[...scanSources]
                          .sort((a, b) => Number(Boolean(b.trusted)) - Number(Boolean(a.trusted)))
                          .slice(0, 2)
                          .map((source, index) => {
                            const label = (source.source || source.title || "").trim();
                            return (
                              <li key={source.url + index}>
                                <a
                                  href={source.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  title={source.title}
                                  className="inline-block max-w-full break-words text-xs underline font-medium"
                                >
                                  {label || resultCopy.showReferences}
                                </a>
                              </li>
                            );
                          })}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            )}
            <div className="egypt-modal-actions">
              <label className="egypt-outline-button" htmlFor="athara-gallery-upload">
                <ImageIcon size={17} />
                {scanCopy.galleryUploadLabel}
              </label>
              <input
                ref={cameraCaptureInputRef}
                id="athara-camera-capture"
                className="sr-only"
                type="file"
                accept="image/*"
                capture="environment"
                aria-label={c.openCamera}
                onChange={(event) => {
                  const input = event.currentTarget;
                  handleImageFiles(input.files, input);
                }}
              />
              <input
                id="athara-gallery-upload"
                className="sr-only"
                type="file"
                accept="image/*"
                multiple
                onChange={(event) => {
                  const input = event.currentTarget;
                  handleImageFiles(input.files, input);
                }}
              />
              {captured && (
                <button
                  className="egypt-outline-button"
                  onClick={() => {
                    setCaptured(null);
                    setCapturedImages([]);
                    setScanResult(null);
                    setScanPreview(null);
                    setScanPreviewUnavailable(false);
                    setScanError(null);
                  }}
                >
                  <Camera size={17} />
                  {lang === "ar" ? "افتح الكاميرا تاني" : "Use camera again"}
                </button>
              )}
              <button className="egypt-outline-button" onClick={closeScanner}>
                {c.close}
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </>
  );
}
