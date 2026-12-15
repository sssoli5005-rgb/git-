export interface ArchaeologicalDiscovery {
  id: string;
  title: Record<string, string>;
  summary: Record<string, string>;
  location: string;
  date: string;
  image: string;
  imageSource: string;
  sourceUrl: string;
  sourceName: string;
  confidence: "confirmed" | "preliminary";
  lastUpdated: string;
}

export const ARCHAEOLOGICAL_DISCOVERIES: ArchaeologicalDiscovery[] = [
  {
    id: "saqqara-cache-2023",
    title: { ar: "اكتشافات سقارة التأريخية", en: "Saqqara Archaeological Discoveries", es: "Descubrimientos arqueológicos de Saqqara", fr: "Découvertes archéologiques de Saqqara", de: "Archäologische Entdeckungen in Saqqara", it: "Scoperte archeologiche a Saqqara", zh: "萨卡拉考古发现", ja: "サッカラの考古学的発見", ko: "사카라 고고학 발견", ru: "Археологические открытия в Саккаре" },
    summary: { ar: "مقابر ومواقيت أثرية قيد الدراسة في جبانة سقارة القديمة.", en: "Tombs and artifacts under study in the ancient Saqqara necropolis.", es: "Tumbas y artefactos en estudio en la necrópolis antigua de Saqqara.", fr: "Tombes et artefacts étudiés dans la nécropole antique de Saqqara.", de: "Gräber und Artefakte in der antiken Nekropole von Sakkara.", it: "Tombe e manufatti in studio nella necropoli antica di Saqqara.", zh: "正在萨卡拉古墓地进行研究的墓葬和文物。", ja: "サッカラ古代墓地で調査中の墓と遺物。", ko: "사카라 고대 네크로폴리스에서 연구 중인 무덤과 유물.", ru: "Гробницы и артефакты, изучаемые в древнем некрополе Саккара." },
    location: "Saqqara, Egypt",
    date: "2023",
    image: "https://commons.wikimedia.org/wiki/Special:Redirect/file/Sakkara-StepPyramid.jpg",
    imageSource: "Wikimedia Commons",
    sourceUrl: "https://egymonuments.gov.eg/",
    sourceName: "Egyptian Ministry of Tourism and Antiquities",
    confidence: "confirmed",
    lastUpdated: "2026-12-15",
  },
  {
    id: "luxor-city-ramses",
    title: { ar: "مدينة الرامسيوم أو \"المدينة الذهبية المفقودة\"", en: "The Luxor archaeological city remains", es: "Restos arqueológicos de Luxor", fr: "Vestiges archéologiques de Louxor", de: "Archäologische Stätte von Luxor", it: "Resti archeologici di Luxor", zh: "卢克索考古遗址", ja: "ルクソールの考古遺跡", ko: "룩소르 고고 유적", ru: "Археологические остатки Луксора" },
    summary: { ar: "بقايا مدينة سكنية أثرية كبيرة قرب الأقصر تعود للعصر المصري القديم.", en: "Large residential archaeological remains near Luxor from ancient Egyptian times.", es: "Amplios restos residenciales cerca de Luxor de la época egipcia antigua.", fr: "Vastes vestiges résidentiels près de Louxor datant de l'Égypte antique.", de: "Umfangreiche Wohnreste bei Luxor aus dem altägyptischen Zeitraum.", it: "Vasti resti residenziali vicino a Luxor risalenti all'antico Egitto.", zh: "卢克索附近古埃及时期的大型居住遗址。", ja: "ルクソール近郊の古代エジプト時代の大規模居住遺跡。", ko: "룩소르 인근 고대 이집트 시대의 대규모 주거 유적.", ru: "Крупные жилые остатки близ Луксора эпохи Древнего Египта." },
    location: "Luxor West Bank, Egypt",
    date: "2021",
    image: "https://commons.wikimedia.org/wiki/Special:Redirect/file/Ramesseum.jpg",
    imageSource: "Wikimedia Commons",
    sourceUrl: "https://egymonuments.gov.eg/",
    sourceName: "Egyptian Ministry of Tourism and Antiquities",
    confidence: "confirmed",
    lastUpdated: "2026-12-15",
  },
];
