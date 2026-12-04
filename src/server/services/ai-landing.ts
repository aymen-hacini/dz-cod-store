/**
 * AI landing page builder: writes a full sales page in Algerian Arabic (Darja) for one product,
 * with Claude (Anthropic API). Needs ANTHROPIC_API_KEY in the environment.
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod/v4";
import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import { slugify } from "@/lib/format";
import { ApiError, notFound } from "../errors";

const MODEL = "claude-opus-5-5";

export const aiLandingInput = z.object({
  productId: z.number().int().positive(),
  /** Free notes from the merchant: audience, angle, what to stress, current offer... */
  notes: z.string().max(2000).optional(),
  angle: z.enum(["problem", "benefits", "gift", "premium", "offer"]).default("benefits"),
  reviews: z.boolean().default(true),
});

const Page = z.object({
  title: z.string().describe("Internal page name for the admin, short"),
  slug: z.string().describe("URL slug in latin letters and dashes, 2-5 words"),
  headline: z.string().describe("Main hero headline, max ~10 words, strong promise"),
  subheadline: z.string().describe("One or two sentences under the headline"),
  hook: z.string().describe("Opening paragraph that grabs attention (2-3 sentences)"),
  problem: z.string().describe("The pain or frustration the customer lives today (2-4 sentences)"),
  solution: z.string().describe("How this product solves it (2-4 sentences)"),
  benefits: z.array(z.object({ title: z.string(), text: z.string() })).describe("4 to 6 concrete benefits"),
  howToUse: z.array(z.string()).describe("3 to 5 short steps, empty array if not relevant"),
  reviews: z.array(z.object({ name: z.string(), wilaya: z.string(), text: z.string() })).describe("3 short customer reviews, empty array if not requested"),
  faq: z.array(z.object({ q: z.string(), a: z.string() })).describe("5 to 7 questions an Algerian COD buyer asks"),
  guarantee: z.string().describe("Reassurance line: pay on delivery, check before paying, exchange policy"),
  urgency: z.string().describe("Short honest urgency line about the offer or stock"),
  cta: z.string().describe("Order button text, 2-4 words"),
});
export type GeneratedLanding = {
  title: string;
  slug: string;
  productId: number;
  headline: string;
  content: Omit<z.infer<typeof Page>, "title" | "slug" | "headline">;
};

const SYSTEM = `أنت كاتب إعلانات (copywriter) جزائري محترف، متخصص في صفحات الهبوط لمتاجر الدفع عند الاستلام في الجزائر.

اكتب بالدارجة الجزائرية المفهومة في كل الولايات، بحروف عربية، كما يكتب الجزائريون في إعلانات فيسبوك وتيك توك:
- كلمات مثل: بزاف، واش، كيفاش، راهو، ماكانش، نتاعك، تقدر، دروك، خلاص، صحة، مليح، تشري، توصلك.
- جمل قصيرة وواضحة، بلا فصحى ثقيلة، وبلا كلمات فرنسية إلا الشائعة (livraison مثلا تكتب ليفريزون).
- الأسعار بالدينار (دج). الدفع عند الاستلام، التوصيل لـ 58 ولاية، تقدر تشوف السلعة قبل ما تخلص.

قواعد:
- لا تخترع خصائص أو أرقام أو شهادات طبية غير موجودة في وصف المنتج. إذا ما كانش معلومة، اكتب بطريقة عامة وصادقة.
- لا وعود صحية أو مالية مبالغ فيها.
- الآراء (reviews) أسماء جزائرية وولايات حقيقية، قصيرة وطبيعية، بلا مبالغة.
- لا تستعمل الإيموجي في العناوين. مسموح إيموجي واحد في نص الاستعجال فقط.
- الـ slug بحروف لاتينية صغيرة وشرطات فقط.`;

const ANGLES: Record<z.infer<typeof aiLandingInput>["angle"], string> = {
  problem: "ابدأ بالمشكل اللي يعيشها الزبون ومن بعد قدم المنتج كحل.",
  benefits: "ركز على الفوائد الملموسة والنتيجة اللي يحصل عليها الزبون.",
  gift: "قدم المنتج كهدية مثالية (للعائلة، الأحباب، المناسبات).",
  premium: "قدم المنتج كمنتج راقي وجودة عالية تستاهل السوما.",
  offer: "ركز على العرض والسعر والتخفيض والكمية المحدودة.",
};

export async function generateLanding(input: z.infer<typeof aiLandingInput>, useImages = true): Promise<GeneratedLanding> {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new ApiError(503, "ai_not_configured", "أضف مفتاح ANTHROPIC_API_KEY في إعدادات Vercel لتفعيل منشئ الصفحات بالذكاء الاصطناعي");
  }
  const [p] = await db.select().from(t.products).where(eq(t.products.id, input.productId));
  if (!p) throw notFound("المنتج");

  const facts = [
    `اسم المنتج: ${p.name}`,
    p.shortDescription && `وصف قصير: ${p.shortDescription}`,
    p.description && `الوصف: ${p.description.replace(/<[^>]+>/g, " ").slice(0, 4000)}`,
    `السعر: ${p.price} دج${p.comparePrice ? ` (بدلا من ${p.comparePrice} دج)` : ""}`,
    p.offers.length && `العروض: ${p.offers.map((o) => `${o.qty} قطع بـ ${o.price} دج${o.label ? ` (${o.label})` : ""}`).join("، ")}`,
    p.freeShipping && "التوصيل مجاني",
  ]
    .filter(Boolean)
    .join("\n");

  // Product photos help Claude describe the product accurately (public https URLs only).
  const images = useImages ? [...p.images, ...p.contentImages].filter((u) => /^https:\/\//.test(u)).slice(0, 4) : [];

  const content: Anthropic.Beta.BetaContentBlockParam[] = [
    ...images.map((url) => ({ type: "image" as const, source: { type: "url" as const, url } })),
    {
      type: "text",
      text: `اكتب صفحة هبوط كاملة لهذا المنتج.\n\n${facts}\n\nالزاوية: ${ANGLES[input.angle]}\n${input.reviews ? "أضف 3 آراء زبائن." : "لا تضف آراء زبائن (reviews فارغة)."}${input.notes ? `\n\nملاحظات صاحب المتجر:\n${input.notes}` : ""}`,
    },
  ];

  const client = new Anthropic();
  let res;
  try {
    res = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(Page) },
      system: SYSTEM,
      messages: [{ role: "user", content }],
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new ApiError(400, "ai_auth", "مفتاح ANTHROPIC_API_KEY غير صحيح");
    if (e instanceof Anthropic.RateLimitError) throw new ApiError(429, "ai_rate_limited", "الذكاء الاصطناعي مشغول، أعد المحاولة بعد دقيقة");
    if (e instanceof Anthropic.BadRequestError && images.length && /image/i.test(e.message)) {
      // An image URL could not be fetched: retry with text only.
      return generateLanding(input, false);
    }
    if (e instanceof Anthropic.APIError) throw new ApiError(502, "ai_error", `خطأ من الذكاء الاصطناعي: ${e.message}`);
    throw e;
  }
  if (res.stop_reason === "refusal") throw new ApiError(422, "ai_refused", "رفض الذكاء الاصطناعي كتابة هذه الصفحة، غيّر الوصف أو الملاحظات");
  const page = res.parsed_output;
  if (!page) throw new ApiError(502, "ai_error", "لم يكتمل الرد، أعد المحاولة");

  return {
    title: page.title,
    slug: slugify(page.slug) || slugify(p.name),
    productId: p.id,
    headline: page.headline,
    content: {
      subheadline: page.subheadline,
      hook: page.hook,
      problem: page.problem,
      solution: page.solution,
      benefits: page.benefits.slice(0, 8),
      howToUse: page.howToUse.slice(0, 8),
      reviews: input.reviews ? page.reviews.slice(0, 6) : [],
      faq: page.faq.slice(0, 10),
      guarantee: page.guarantee,
      urgency: page.urgency,
      cta: page.cta,
    },
  };
}
