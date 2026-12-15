import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LanguageProvider } from "@/i18n/language";
import { TouristHome } from "./tourist-home";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("TouristHome original homepage layout", () => {
  it("renders the original header and quick information cards", () => {
    render(
      <LanguageProvider>
        <TouristHome onStartChat={vi.fn()} />
      </LanguageProvider>,
    );

    expect(screen.getByRole("banner")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "الرئيسية" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "اكتشف مصر من زاوية جديدة" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /معلومات عن الموقع/ }));
    expect(screen.getByRole("heading", { name: "اكتشف حكاية كل أثر" })).toBeInTheDocument();
  });

  it("offers a native mobile camera capture without changing gallery uploads", () => {
    render(
      <LanguageProvider>
        <TouristHome onStartChat={vi.fn()} />
      </LanguageProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /أدوات وتماثيل/ }));
    fireEvent.click(screen.getByRole("button", { name: /الماسح الضوئي/ }));

    const cameraCaptureInput = screen.getByLabelText("افتح الكاميرا");
    expect(cameraCaptureInput).toHaveAttribute("capture", "environment");
    expect(screen.queryByRole("button", { name: "تشغيل الكاميرا" })).not.toBeInTheDocument();
    const nativeCameraClick = vi.spyOn(cameraCaptureInput, "click");
    expect(screen.getByLabelText(/ارفع صورة/)).not.toHaveAttribute("capture");
    const cameraButton = screen.getByRole("button", { name: "افتح الكاميرا" });
    fireEvent.touchStart(cameraButton);
    fireEvent.touchEnd(cameraButton);
    fireEvent.click(cameraButton);
    expect(nativeCameraClick).toHaveBeenCalledOnce();
  });

  it("bounds the fallback canvas for large iPhone HEIC uploads without createImageBitmap", async () => {
    class TestImage {
      naturalWidth = 4032;
      naturalHeight = 3024;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;

      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }

    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage,
      getImageData: vi.fn((_x: number, _y: number, width: number, height: number) => ({
        data: new Uint8ClampedArray(width * height * 4),
      })),
      putImageData: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
      "data:image/jpeg;base64,dGVzdA==",
    );
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:iphone-heic-test");
    const revokeObjectURL = vi.spyOn(URL, "revokeObjectURL");
    const fetchMock = vi.fn(async () => Response.json({
      ok: true,
      identificationStatus: "probable",
      analysis: "أقرب احتمال تدعمه الصورة: قطعة أثرية مصرية قديمة.",
      visualHypotheses: ["قطعة أثرية مصرية قديمة"],
      visualDescription: { object_type: "قطعة أثرية" },
      confidenceByField: { identity: "low" },
    }));
    vi.stubGlobal("Image", TestImage);
    vi.stubGlobal("createImageBitmap", undefined);
    vi.stubGlobal("fetch", fetchMock);

    render(
      <LanguageProvider>
        <TouristHome onStartChat={vi.fn()} />
      </LanguageProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /أدوات وتماثيل/ }));
    fireEvent.click(screen.getByRole("button", { name: /الماسح الضوئي/ }));
    const upload = screen.getByLabelText("افتح الكاميرا");
    fireEvent.change(upload, {
      target: {
        files: [new File(["heic-photo"], "artifact.heic", { type: "image/heic" })],
      },
    });

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    expect(drawImage).toHaveBeenCalledWith(
      expect.any(TestImage),
      0,
      0,
      1800,
      1350,
    );
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:iphone-heic-test");
  });

  it("preserves uploaded image bytes and uses the official Arabic description", async () => {
    class TestImage {
      naturalWidth = 640;
      naturalHeight = 480;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;

      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }

    const canvasContext = {
      drawImage: vi.fn(),
      getImageData: vi.fn((_x: number, _y: number, width: number, height: number) => ({
        data: new Uint8ClampedArray(width * height * 4),
      })),
      putImageData: vi.fn(),
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      canvasContext as unknown as CanvasRenderingContext2D,
    );
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
      "data:image/jpeg;base64,dGVzdA==",
    );
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:artifact-test");
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => {
      return Response.json({
        ok: true,
        analysis: "A first visual observation from the uploaded artifact photo.",
        identificationStatus: "confirmed",
        matchedArtifact: {
          name: "تمثال نفتيس",
          location: "متحف المومياوات، الأقصر",
          period: "العصر البطلمي",
          url: "https://egymonuments.gov.eg/en/collections/statue-of-nephthys-6/",
          description: "English museum description.",
        },
        sourceStory: "English museum description.",
        localizedDescription: "تُعدّ نفتيس من أهم الربّات الحاميات للمتوفى.",
        visualMatchMethod: "Perceptual official catalog fingerprint",
        sources: [{
          title: "Ministry of Tourism and Antiquities, Egypt",
          source: "Ministry of Tourism and Antiquities, Egypt",
          url: "https://egymonuments.gov.eg/en/collections/statue-of-nephthys-6/",
          snippet: "English museum description.",
          trusted: true,
        }, {
          title: "Wikipedia",
          source: "Wikipedia",
          url: "https://en.wikipedia.org/wiki/Nephthys",
          trusted: false,
        }],
        confidenceByField: { identity: "high", place: "medium", period: "medium" },
      });
    });
    vi.stubGlobal("Image", TestImage);
    vi.stubGlobal("fetch", fetchMock);

    render(
      <LanguageProvider>
        <TouristHome onStartChat={vi.fn()} />
      </LanguageProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /أدوات وتماثيل/ }));
    fireEvent.click(screen.getByRole("button", { name: /الماسح الضوئي/ }));
    const cameraCaptureInput = screen.getByLabelText("افتح الكاميرا");
    const uploadedFile = new File(["photo"], "artifact.jpg", { type: "image/jpeg" });
    const secondUploadedFile = new File(["second"], "artifact-two.jpg", { type: "image/jpeg" });
    for (const file of [uploadedFile, secondUploadedFile]) {
      Object.defineProperty(file, "arrayBuffer", {
        value: async () => new TextEncoder().encode(file.name).buffer,
      });
    }
    fireEvent.change(cameraCaptureInput, {
      target: { files: [uploadedFile, secondUploadedFile] },
    });

    expect(await screen.findByRole("img", { name: "الصورة الملتقطة" })).toBeInTheDocument();
    expect(cameraCaptureInput).toHaveValue("");
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("تمثال نفتيس")).toBeInTheDocument();
    expect(await screen.findByText("متحف المومياوات، الأقصر")).toBeInTheDocument();
    expect(await screen.findByText("العصر البطلمي")).toBeInTheDocument();
    const requestBody = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(requestBody.originalImage).toBe("data:image/jpeg;base64,YXJ0aWZhY3QuanBn");
    expect(requestBody.images).toHaveLength(2);
    expect(await screen.findByText("تُعدّ نفتيس من أهم الربّات الحاميات للمتوفى.")).toBeInTheDocument();
    expect(screen.queryByText(/الاسم مرجّح؛ يحتاج المطابقة/)).not.toBeInTheDocument();
    expect(screen.queryByText(/لم نتعرف على القطعة/)).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url) === "/api/guide")).toBe(false);
    expect(screen.queryByRole("link", { name: "Wikipedia" })).not.toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "المصادر" })).toBeInTheDocument();
    const sourceLink = document.querySelector(
      'a[href="https://egymonuments.gov.eg/en/collections/statue-of-nephthys-6/"]',
    );
    expect(sourceLink).toBeVisible();
    expect(sourceLink).toHaveTextContent("Ministry of Tourism and Antiquities");
    expect(await screen.findByRole("link", { name: /Ministry of Tourism and Antiquities/ }))
      .toBeInTheDocument();
  });

  it("sends one scan request and shows only its final technical error", async () => {
    class TestImage {
      naturalWidth = 640;
      naturalHeight = 480;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;

      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }

    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: vi.fn(),
      getImageData: vi.fn((_x: number, _y: number, width: number, height: number) => ({
        data: new Uint8ClampedArray(width * height * 4),
      })),
      putImageData: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
      "data:image/jpeg;base64,dGVzdA==",
    );
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:single-scan-test");
    let resolveScan!: (response: Response) => void;
    const pendingScan = new Promise<Response>((resolve) => {
      resolveScan = resolve;
    });
    const fetchMock = vi.fn(async () => pendingScan);
    vi.stubGlobal("Image", TestImage);
    vi.stubGlobal("fetch", fetchMock);

    render(
      <LanguageProvider>
        <TouristHome onStartChat={vi.fn()} />
      </LanguageProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /أدوات وتماثيل/ }));
    fireEvent.click(screen.getByRole("button", { name: /الماسح الضوئي/ }));
    fireEvent.change(screen.getByLabelText("افتح الكاميرا"), {
      target: { files: [new File(["photo"], "artifact.jpg", { type: "image/jpeg" })] },
    });

    expect(await screen.findByText("جاري تحليل الصورة تلقائيًا...")).toBeInTheDocument();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    expect(screen.queryByText(/Stone relief with carved figures/)).not.toBeInTheDocument();

    resolveScan(Response.json(
      { ok: false, error: "The scanner service returned HTTP 503." },
      { status: 503 },
    ));
    expect(await screen.findByText("The scanner service returned HTTP 503.")).toBeInTheDocument();
    expect(screen.queryByText(/Stone relief with carved figures/)).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("shows the busy message instead of a visual-only result when all vision providers fail", async () => {
    class TestImage {
      naturalWidth = 640;
      naturalHeight = 480;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;

      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }

    class TestImageData {
      constructor(
        public readonly data: Uint8ClampedArray,
        public readonly width: number,
        public readonly height: number,
      ) {}
    }

    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: vi.fn(),
      getImageData: vi.fn((_x: number, _y: number, width: number, height: number) => ({
        data: new Uint8ClampedArray(width * height * 4),
      })),
      putImageData: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
      "data:image/jpeg;base64,dGVzdA==",
    );
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:busy-provider-test");
    vi.stubGlobal("Image", TestImage);
    vi.stubGlobal("ImageData", TestImageData);
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      ok: true,
      identificationStatus: "unverified",
      analysis: "النظام مشغول دلوقتي. جرّب تاني بعد دقيقة.",
      confidenceByField: { inscription: "low", translation: "low", place: "low" },
      visionDiagnostics: { provider: "No vision engine completed" },
      sources: [],
    })));

    render(
      <LanguageProvider>
        <TouristHome onStartChat={vi.fn()} />
      </LanguageProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /الكتابة الهيروغليفية/ }));
    fireEvent.click(screen.getByRole("button", { name: /الماسح الضوئي/ }));
    fireEvent.change(screen.getByLabelText("افتح الكاميرا"), {
      target: { files: [new File(["photo"], "inscription.jpg", { type: "image/jpeg" })] },
    });

    expect(await screen.findByText("النظام مشغول دلوقتي. جرّب تاني بعد دقيقة."))
      .toBeInTheDocument();
    expect(screen.queryByText(/وصف بصري فقط، لم يتم التحقق من هوية القطعة/))
      .not.toBeInTheDocument();
    expect(screen.queryByText(/درجة الثقة التقديرية لكل معلومة/)).not.toBeInTheDocument();
  });

  it("shows a close-up tip and probable status for an uncertain inscription scan", async () => {
    class TestImage {
      naturalWidth = 640;
      naturalHeight = 480;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;

      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }

    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: vi.fn(),
      getImageData: vi.fn((_x: number, _y: number, width: number, height: number) => ({
        data: new Uint8ClampedArray(width * height * 4),
      })),
      putImageData: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
      "data:image/jpeg;base64,dGVzdA==",
    );
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:hieroglyph-tip-test");
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) === "/api/guide") {
        return Response.json({
          ok: true,
          answer:
            "يوثق النقش مشهد تقديم القرابين داخل منظر ديني قديم، ويعرض تفاصيل مرتبطة بطقوس تقديم الطعام والقرابين أمام الإله. يظل قراءة النص وترجمة العلامات بحاجة إلى صورة أقرب وأكثر وضوحًا.",
          model: "test-guide",
        });
      }
      return Response.json({
        ok: true,
        identificationStatus: "probable",
        hieroglyphsNeedCloseup: true,
        analysis: [
          "1. ما الذي نراه؟\nنقش على جدار أثري.",
          "2. الموقع\nوادي الملوك.",
          "3. القصة والخلفية التاريخية\nيوثق النقش مشهد تقديم القرابين.",
          "4. أهم ما يميزها\nعلامات واضحة في أعلى الجدار.",
        ].join("\n\n"),
        matchedArtifact: {
          name: "نقش تجريبي",
          location: "موقع أثري موثق",
          url: "https://egymonuments.gov.eg/ar/monuments/example/",
        },
        visualDescription: {
          object_type: "relief_or_inscription",
          symbols: ["Gardiner G43 (Bird)", "Gardiner M17 (Water ripple)"],
          visualDescription: "لوحة جدارية مصرية قديمة.",
          identityEvidence: "لا يمكن قراءة النص بالكامل.",
          visibleText: "𓇳 𓏏 𓊹",
          transliteration: "rꜥ t nṯr",
          translation: "تقديم قربان",
          visibleText: "𓇳 𓏏 𓊹",
          transliteration: "rꜥ t nṯr",
          translation: "تقديم قربان",
        },
        sourceStory: "يوثق النقش مشهد تقديم القرابين.",
        sources: [{
          title: "Official monuments archive",
          source: "Official monuments archive",
          snippet: "يوثق النقش مشهد تقديم القرابين.",
          url: "https://egymonuments.gov.eg/ar/monuments/example/",
          trusted: true,
        }],
        confidenceByField: { identity: "medium", place: "medium", inscription: "low", translation: "low" },
      });
    });
    class TestImageData {
      constructor(
        public readonly data: Uint8ClampedArray,
        public readonly width: number,
        public readonly height: number,
      ) {}
    }
    vi.stubGlobal("Image", TestImage);
    vi.stubGlobal("ImageData", TestImageData);
    vi.stubGlobal("fetch", fetchMock);

    render(
      <LanguageProvider>
        <TouristHome onStartChat={vi.fn()} />
      </LanguageProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /الكتابة الهيروغليفية/ }));
    fireEvent.click(screen.getByRole("button", { name: /الماسح الضوئي/ }));
    fireEvent.change(screen.getByLabelText("افتح الكاميرا"), {
      target: { files: [new File(["photo"], "inscription.jpg", { type: "image/jpeg" })] },
    });

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).mode).toBe("hieroglyphs");
    expect(fetchMock.mock.calls.some(([url]) => String(url) === "/api/guide")).toBe(false);
    expect(await screen.findByText(/الاسم مرجّح؛ يحتاج المطابقة إلى تأكيد بصري مرجعي/))
      .toBeInTheDocument();
    expect(await screen.findByText(/يوثق النقش مشهد تقديم القرابين/)).toBeInTheDocument();
    expect(screen.queryByText("وادي الملوك.")).not.toBeInTheDocument();
    expect(screen.queryByText("علامات واضحة في أعلى الجدار.")).not.toBeInTheDocument();
    expect(await screen.findByText(/لترجمة أدق، ارفع صورة قريبة ومستقيمة وواضحة/))
      .toBeInTheDocument();
    expect(screen.queryByText(/Gardiner G43/)).not.toBeInTheDocument();
    expect(screen.queryByText(/وصف بصري فقط/)).not.toBeInTheDocument();
    expect(await screen.findByText(/العلامات المقروءة: 𓇳 𓏏 𓊹/))
      .toBeInTheDocument();
    expect(await screen.findByText(/الترجمة: تقديم قربان/)).toBeInTheDocument();
    expect(screen.queryByText(/درجة الثقة التقديرية لكل معلومة/)).not.toBeInTheDocument();
    expect(document.querySelector(
      'a[href="https://egymonuments.gov.eg/ar/monuments/example/"]',
    )).toBeInTheDocument();
  });

  it("hides unverified hieroglyphic claims that have no matching trusted source", async () => {
    class TestImage {
      naturalWidth = 640;
      naturalHeight = 480;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;

      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    class TestImageData {
      constructor(
        public readonly data: Uint8ClampedArray,
        public readonly width: number,
        public readonly height: number,
      ) {}
    }

    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: vi.fn(),
      getImageData: vi.fn((_x: number, _y: number, width: number, height: number) => ({
        data: new Uint8ClampedArray(width * height * 4),
      })),
      putImageData: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
      "data:image/jpeg;base64,dGVzdA==",
    );
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:unverified-inscription-test");
    vi.stubGlobal("Image", TestImage);
    vi.stubGlobal("ImageData", TestImageData);
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      ok: true,
      identificationStatus: "unverified",
      hieroglyphsNeedCloseup: true,
      analysis: [
        "1. ما الذي نراه؟\nلوحة من مقبرة رمسيس السادس.",
        "2. الموقع\nوادي الملوك.",
        "3. القصة والخلفية التاريخية\nيصور المشهد أسرى من النوبة.",
        "ترجمة النص الظاهر في الصورة: آمون يحمي الملك.",
      ].join("\n\n"),
      sources: [],
    })));

    render(
      <LanguageProvider>
        <TouristHome onStartChat={vi.fn()} />
      </LanguageProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /الكتابة الهيروغليفية/ }));
    fireEvent.click(screen.getByRole("button", { name: /الماسح الضوئي/ }));
    fireEvent.change(screen.getByLabelText("افتح الكاميرا"), {
      target: { files: [new File(["photo"], "inscription.jpg", { type: "image/jpeg" })] },
    });

    expect(await screen.findByText(/لوحة من مقبرة رمسيس السادس/)).toBeInTheDocument();
    expect(screen.queryByText(/وادي الملوك/)).not.toBeInTheDocument();
    expect(screen.queryByText(/أسرى من النوبة/)).not.toBeInTheDocument();
    expect(await screen.findByText(/لترجمة أدق، ارفع صورة قريبة ومستقيمة وواضحة/))
      .toBeInTheDocument();
  });

  it("shows a supported visual candidate without calling it a visual-only result", async () => {
    class TestImage {
      naturalWidth = 640;
      naturalHeight = 480;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;

      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }

    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: vi.fn(),
      getImageData: vi.fn((_x: number, _y: number, width: number, height: number) => ({
        data: new Uint8ClampedArray(width * height * 4),
      })),
      putImageData: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
      "data:image/jpeg;base64,dGVzdA==",
    );
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:visual-candidate-test");
    vi.stubGlobal("Image", TestImage);
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      ok: true,
      identificationStatus: "unverified",
      analysis: [
        "أقرب احتمال تدعمه الصورة: تمثال نفرتيتي.",
        "القرينة البصرية: التاج الأزرق المسطح وتماثل الوجه.",
      ].join("\n\n"),
      visualHypotheses: ["تمثال نفرتيتي"],
      visualDescription: {
        object_type: "تمثال نصفي",
        possibilities: ["تمثال نفرتيتي"],
        visualDescription: "تمثال أنثوي بتاج أزرق مسطح.",
      },
      confidenceByField: { identity: "medium" },
      sources: [],
    })));

    render(
      <LanguageProvider>
        <TouristHome onStartChat={vi.fn()} />
      </LanguageProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /أدوات وتماثيل/ }));
    fireEvent.click(screen.getByRole("button", { name: /الماسح الضوئي/ }));
    fireEvent.change(screen.getByLabelText("افتح الكاميرا"), {
      target: { files: [new File(["photo"], "nefertiti.jpg", { type: "image/jpeg" })] },
    });

    expect(await screen.findByText(/تمثال نفرتيتي/)).toBeInTheDocument();
    expect(screen.getByText(/التاج الأزرق المسطح/)).toBeInTheDocument();
    expect(await screen.findByText(/درجة الثقة التقديرية/)).toHaveTextContent(
      /التعرّف على القطعة — متوسطة/,
    );
    expect(screen.queryByText(/وصف بصري فقط، لم يتم التحقق من هوية القطعة/))
      .not.toBeInTheDocument();
    expect(screen.queryByText(/لم نتعرف على القطعة/)).not.toBeInTheDocument();
  });

  it("hides location guesses when an unverified scan has no story", async () => {
    class TestImage {
      naturalWidth = 640;
      naturalHeight = 480;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;

      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }

    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: vi.fn(),
      getImageData: vi.fn((_x: number, _y: number, width: number, height: number) => ({
        data: new Uint8ClampedArray(width * height * 4),
      })),
      putImageData: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
      "data:image/jpeg;base64,dGVzdA==",
    );
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:unverified-artifact-test");
    vi.stubGlobal("Image", TestImage);
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      ok: true,
      identificationStatus: "unverified",
      analysis: [
        "1. ما الذي نراه؟\nمعبد الكرنك — احتمال غير مؤكد.\nالوصف: نقش بارز يعرض مشهد تقديم القرابين.",
        "2. الموقع\nالأقصر.",
      ].join("\n\n"),
      visualDescription: {
        object_type: "نقش بارز على جدار حجري",
        material: "حجر",
        symbols: ["كتابات"],
        style: "نقش بارز",
      },
      researchCandidate: {
        name: "قطعة غير مطابقة للصورة",
        url: "https://egymonuments.gov.eg/ar/collections/object-123/",
        sourceBacked: false,
      },
      sources: [{
        title: "Museum catalogue",
        source: "Museum catalogue",
        url: "https://egymonuments.gov.eg/ar/collections/object-123/",
        trusted: true,
      }],
      confidenceByField: { identity: "low", place: "low", period: "low" },
    })));

    render(
      <LanguageProvider>
        <TouristHome onStartChat={vi.fn()} />
      </LanguageProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /أدوات وتماثيل/ }));
    fireEvent.click(screen.getByRole("button", { name: /الماسح الضوئي/ }));
    fireEvent.change(screen.getByLabelText("افتح الكاميرا"), {
      target: { files: [new File(["photo"], "wall.jpg", { type: "image/jpeg" })] },
    });

    expect(await screen.findByText(/نقش بارز على جدار حجري/)).toBeInTheDocument();
    expect(screen.queryByText("قطعة غير مطابقة للصورة")).not.toBeInTheDocument();
    expect(screen.queryByText(/معبد الكرنك/)).not.toBeInTheDocument();
    expect(screen.queryByText(/الأقصر/)).not.toBeInTheDocument();
    expect(document.querySelector('a[href="https://egymonuments.gov.eg/ar/collections/object-123/"]'))
      .toBeInTheDocument();
    expect(screen.getByText(/وصف بصري فقط، لم يتم التحقق من هوية القطعة/)).toBeInTheDocument();
    expect(await screen.findByText(/لم نتعرف على القطعة/)).toBeInTheDocument();
  });

  it.each([
    {
      label: "تمثال منفرد",
      category: /أدوات وتماثيل/,
      mode: "objects",
      fileName: "statue.jpg",
      resultText: "تمثال ذهبي بغطاء رأس وجلسة مستقيمة.",
    },
    {
      label: "معبَد أو موقع",
      category: /أدوات وتماثيل/,
      mode: "objects",
      fileName: "temple.jpg",
      resultText: "واجهة معبد حجرية بأعمدة ومسار دخول.",
    },
  ])("renders completed $label analysis without timeout text", async ({ category, mode, fileName, resultText }) => {
    class TestImage {
      naturalWidth = 640;
      naturalHeight = 480;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }

    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: vi.fn(),
      getImageData: vi.fn((_x: number, _y: number, width: number, height: number) => ({
        data: new Uint8ClampedArray(width * height * 4),
      })),
      putImageData: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
      "data:image/jpeg;base64,dGVzdA==",
    );
    vi.stubGlobal("Image", TestImage);
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => Response.json({
      ok: true,
      identificationStatus: "unverified",
      analysis: resultText,
      visualDescription: resultText,
      sources: [],
    }));
    vi.stubGlobal("fetch", fetchMock);

    render(
      <LanguageProvider>
        <TouristHome onStartChat={vi.fn()} />
      </LanguageProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: category }));
    fireEvent.click(screen.getByRole("button", { name: /الماسح الضوئي/ }));
    fireEvent.change(screen.getByLabelText("افتح الكاميرا"), {
      target: { files: [new File(["photo"], fileName, { type: "image/jpeg" })] },
    });

    expect(await screen.findByText(resultText)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).mode).toBe(mode);
    expect(screen.queryByText(/أخد وقت أطول|longer than 5 minutes|تجاوزت/i)).not.toBeInTheDocument();
  });
});
