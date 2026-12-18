import type { LandingContent } from "@/db/schema";
import { Img } from "@/components/Img";
import { SIZES } from "@/lib/images";

/**
 * Landing page story. Text written by the AI builder (or by hand) is woven between the page
 * images in the order the AI designs its 9:16 posters: hero, benefit, detail, offer.
 * Every part is optional, so a page with only images still renders as a clean image stack.
 */

const Check = () => (
  <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);

/** `hero`: the first image, the one the visitor sees first: fetched before anything else. The rest load as the visitor scrolls. */
function Poster({ src, alt, hero, bleed }: { src?: string; alt: string; hero?: boolean; bleed?: boolean }) {
  if (!src) return null;
  return (
    <Img
      src={src}
      alt={alt}
      sizes={SIZES.column}
      loading={hero ? "eager" : "lazy"}
      fetchPriority={hero ? "high" : undefined}
      className={bleed ? "block w-full" : "block w-full rounded-[28px] shadow-[0_24px_48px_-28px_rgb(10_26_63/0.55)]"}
    />
  );
}

function CtaButton({ cta, className = "" }: { cta: string; className?: string }) {
  return (
    <a
      href="#order-form"
      className={`group inline-flex items-center justify-center gap-2 rounded-2xl bg-brand px-7 py-3.5 text-lg font-extrabold text-white shadow-[0_12px_24px_-12px_var(--brand)] transition active:scale-[0.97] ${className}`}
    >
      {cta}
      <svg viewBox="0 0 24 24" className="size-5 transition-transform group-hover:-translate-x-1" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M15 6l-6 6 6 6" />
      </svg>
    </a>
  );
}

export function LandingStory({ c, images, headline, title, cta }: { c: LandingContent; images: string[]; headline: string | null; title: string; cta: string }) {
  const hasText = Object.values(c).some((v) => (Array.isArray(v) ? v.length : v));
  const [hero, benefitImg, detailImg, offerImg, ...rest] = images;

  // No written content: keep the classic headline + image stack.
  if (!hasText) {
    return (
      <>
        {headline && <h1 className="px-4 pt-6 pb-3 text-center text-2xl font-extrabold leading-snug text-ink">{headline}</h1>}
        {images.map((src, i) => (
          <Poster key={src + i} src={src} alt={i === 0 ? title : ""} hero={i === 0} bleed />
        ))}
      </>
    );
  }

  return (
    <div className="pb-4">
      {/* hero: poster full width, headline card pulled up over its bottom edge */}
      <header>
        <Poster src={hero} alt={title} hero bleed />
        <div className={`relative z-10 mx-4 rounded-[28px] bg-white px-5 pb-6 pt-6 text-center shadow-[0_20px_50px_-24px_rgb(10_26_63/0.45)] ring-1 ring-slate-100 ${hero ? "-mt-16" : "mt-5"}`}>
          {headline && <h1 className="text-[1.75rem] font-black leading-[1.35] text-ink text-balance">{headline}</h1>}
          {c.subheadline && <p className="mx-auto mt-3 max-w-md text-[1.05rem] leading-relaxed text-slate-600">{c.subheadline}</p>}
          <CtaButton cta={cta} className="mt-5 w-full" />
          <ul className="mt-4 flex flex-wrap justify-center gap-2 text-[13px] font-bold text-ink/80">
            {["الدفع عند الاستلام", "توصيل لـ 58 ولاية", "تشوف السلعة قبل ما تخلص"].map((t) => (
              <li key={t} className="flex items-center gap-1 rounded-full bg-brand-soft px-3 py-1">
                <span className="text-brand"><Check /></span>
                {t}
              </li>
            ))}
          </ul>
        </div>
      </header>

      {c.hook && (
        <p className="mx-6 mt-9 border-r-4 border-brand pr-4 text-[1.2rem] font-bold leading-[1.9] text-ink">{c.hook}</p>
      )}

      {/* before / after: the one bold moment of the page */}
      {(c.problem || c.solution) && (
        <section className="mx-4 mt-9 overflow-hidden rounded-[28px]">
          {c.problem && (
            <div className="bg-slate-100 px-5 pb-7 pt-5">
              <span className="inline-block rounded-full bg-slate-300/70 px-3 py-0.5 text-xs font-extrabold text-slate-700">قبل</span>
              <p className="mt-2 leading-[1.95] text-slate-700">{c.problem}</p>
            </div>
          )}
          {c.solution && (
            <div className="relative bg-brand px-5 pb-6 pt-7 text-white">
              {c.problem && (
                <span className="absolute -top-5 right-1/2 grid size-10 translate-x-1/2 place-items-center rounded-full bg-white text-brand shadow-md" aria-hidden>
                  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M6 13l6 6 6-6" /></svg>
                </span>
              )}
              <span className="inline-block rounded-full bg-white/20 px-3 py-0.5 text-xs font-extrabold">من بعد</span>
              <p className="mt-2 font-semibold leading-[1.95]">{c.solution}</p>
            </div>
          )}
        </section>
      )}

      {benefitImg && (
        <div className="mx-4 mt-9">
          <Poster src={benefitImg} alt="" />
        </div>
      )}

      {!!c.benefits?.length && (
        <section className="mx-4 mt-10">
          <h2 className="mb-4 px-1 text-[1.4rem] font-black text-ink">علاش تختارو</h2>
          <ul className="grid grid-cols-2 gap-3">
            {c.benefits.map((b, i) => (
              <li
                key={i}
                className={`rounded-3xl p-4 ${i === 0 ? "col-span-2 bg-ink text-white" : "bg-brand-soft text-ink"} ${i > 0 && i === c.benefits!.length - 1 && i % 2 === 1 ? "col-span-2" : ""}`}
              >
                <span className={`grid size-8 place-items-center rounded-full ${i === 0 ? "bg-brand text-white" : "bg-white text-brand shadow-sm"}`}>
                  <Check />
                </span>
                <h3 className={`mt-3 font-extrabold leading-snug ${i === 0 ? "text-lg" : ""}`}>{b.title}</h3>
                <p className={`mt-1 text-[0.95rem] leading-relaxed ${i === 0 ? "text-white/75" : "text-slate-600"}`}>{b.text}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {detailImg && (
        <div className="mx-4 mt-9">
          <Poster src={detailImg} alt="" />
        </div>
      )}

      {!!c.howToUse?.length && (
        <section className="mx-4 mt-10">
          <h2 className="mb-4 px-1 text-[1.4rem] font-black text-ink">كيفاش تستعملو</h2>
          <ol className="relative space-y-4 pr-1">
            <span className="absolute bottom-4 right-[19px] top-4 w-0.5 bg-gradient-to-b from-brand to-brand/10" aria-hidden />
            {c.howToUse.map((s, i) => (
              <li key={i} className="relative flex gap-3">
                <span className="relative grid size-10 shrink-0 place-items-center rounded-full bg-brand text-base font-black text-white ring-4 ring-white num">{i + 1}</span>
                <p className="flex-1 rounded-2xl bg-slate-50 px-4 py-2.5 leading-relaxed text-slate-700">{s}</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {!!c.reviews?.length && (
        <section className="mt-10">
          <h2 className="mb-4 px-5 text-[1.4rem] font-black text-ink">واش قالو الزبائن</h2>
          <div className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2">
            {c.reviews.map((r, i) => (
              <figure key={i} className="w-[82%] shrink-0 snap-center rounded-3xl border border-slate-200 bg-white p-4 shadow-[0_10px_30px_-22px_rgb(10_26_63/0.5)]">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-full bg-brand-soft text-lg font-black text-brand">{r.name.trim().charAt(0)}</span>
                  <figcaption className="leading-tight">
                    <span className="block font-extrabold text-ink">{r.name}</span>
                    <span className="text-sm text-slate-500">{r.wilaya}</span>
                  </figcaption>
                  <span className="mr-auto text-sm tracking-tight text-amber-400" aria-label="5 نجوم">★★★★★</span>
                </div>
                <blockquote className="mt-3 leading-relaxed text-slate-700">{r.text}</blockquote>
              </figure>
            ))}
          </div>
        </section>
      )}

      {(offerImg || c.urgency || c.guarantee) && (
        <section className="mx-4 mt-10 overflow-hidden rounded-[28px] bg-ink text-white">
          {offerImg && <Poster src={offerImg} alt="" bleed />}
          {(c.urgency || c.guarantee) && (
            <div className="relative px-5 py-6 text-center">
              <div className="pointer-events-none absolute -top-24 left-1/2 size-48 -translate-x-1/2 rounded-full bg-brand/50 blur-3xl" aria-hidden />
              {c.urgency && <p className="relative text-xl font-black leading-snug">{c.urgency}</p>}
              {c.guarantee && (
                <p className="relative mx-auto mt-3 flex max-w-sm items-start gap-2 rounded-2xl bg-white/10 px-4 py-3 text-right text-sm leading-relaxed text-white/85">
                  <svg viewBox="0 0 24 24" className="mt-0.5 size-5 shrink-0 text-emerald-300" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z" /><path d="m9 12 2 2 4-4" /></svg>
                  {c.guarantee}
                </p>
              )}
              <CtaButton cta={cta} className="relative mt-5 w-full" />
            </div>
          )}
        </section>
      )}

      {rest.map((src, i) => (
        <div key={src + i} className="mx-4 mt-6">
          <Poster src={src} alt="" />
        </div>
      ))}
    </div>
  );
}

export function LandingFaq({ c }: { c: LandingContent }) {
  if (!c.faq?.length) return null;
  return (
    <section className="px-4 pt-10">
      <h2 className="mb-4 px-1 text-[1.4rem] font-black text-ink">أسئلة متكررة</h2>
      <div className="space-y-2">
        {c.faq.map((f, i) => (
          <details key={i} className="group rounded-2xl bg-slate-50 px-4 py-3.5 open:bg-brand-soft">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-bold text-ink">
              {f.q}
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white text-brand shadow-sm transition-transform duration-300 group-open:rotate-45" aria-hidden>+</span>
            </summary>
            <p className="mt-2 leading-relaxed text-slate-600">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
