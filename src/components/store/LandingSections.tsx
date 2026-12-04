import type { LandingContent } from "@/db/schema";

/** Text sections of a landing page (written by the AI builder or by hand). Each part is optional. */
export function LandingIntro({ c }: { c: LandingContent }) {
  if (!c.subheadline) return null;
  return <p className="px-5 pb-5 text-center text-lg leading-relaxed text-slate-600">{c.subheadline}</p>;
}

export function LandingBody({ c, cta }: { c: LandingContent; cta: string }) {
  if (!Object.values(c).some((v) => (Array.isArray(v) ? v.length : v))) return null;
  return (
    <div className="space-y-8 px-5 py-8">
      {c.hook && <p className="text-lg font-semibold leading-loose text-ink">{c.hook}</p>}

      {!!c.benefits?.length && (
        <section>
          <ul className="grid gap-3">
            {c.benefits.map((b, i) => (
              <li key={i} className="flex gap-3 rounded-2xl bg-brand-soft/60 p-4">
                <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-brand text-white">
                  <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
                </span>
                <div>
                  <h3 className="font-extrabold text-ink">{b.title}</h3>
                  <p className="mt-1 leading-relaxed text-slate-600">{b.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(c.problem || c.solution) && (
        <section className="space-y-4">
          {c.problem && <p className="rounded-2xl border-r-4 border-slate-300 bg-slate-50 p-4 leading-loose text-slate-700">{c.problem}</p>}
          {c.solution && <p className="rounded-2xl border-r-4 border-brand bg-white p-4 leading-loose text-ink shadow-sm">{c.solution}</p>}
        </section>
      )}

      {!!c.howToUse?.length && (
        <section>
          <h2 className="mb-3 text-xl font-extrabold text-ink">كيفاش تستعملو</h2>
          <ol className="space-y-2">
            {c.howToUse.map((s, i) => (
              <li key={i} className="flex gap-3">
                <span className="grid size-7 shrink-0 place-items-center rounded-full border-2 border-brand text-sm font-extrabold text-brand num">{i + 1}</span>
                <span className="pt-0.5 leading-relaxed text-slate-700">{s}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {!!c.reviews?.length && (
        <section>
          <h2 className="mb-3 text-xl font-extrabold text-ink">واش قالو الزبائن</h2>
          <div className="space-y-3">
            {c.reviews.map((r, i) => (
              <figure key={i} className="rounded-2xl border border-slate-200 p-4">
                <div className="text-amber-400" aria-label="5 نجوم">★★★★★</div>
                <blockquote className="mt-1 leading-relaxed text-slate-700">{r.text}</blockquote>
                <figcaption className="mt-2 text-sm font-bold text-ink">{r.name} <span className="font-normal text-slate-400">· {r.wilaya}</span></figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      {(c.urgency || c.guarantee) && (
        <section className="space-y-2 rounded-2xl bg-ink p-5 text-center text-white">
          {c.urgency && <p className="text-lg font-extrabold">{c.urgency}</p>}
          {c.guarantee && <p className="text-sm leading-relaxed text-white/80">{c.guarantee}</p>}
          <a href="#order-form" className="mt-2 inline-block rounded-xl bg-brand px-6 py-3 font-extrabold text-white">{cta}</a>
        </section>
      )}
    </div>
  );
}

export function LandingFaq({ c }: { c: LandingContent }) {
  if (!c.faq?.length) return null;
  return (
    <section className="px-5 pt-8">
      <h2 className="mb-3 text-xl font-extrabold text-ink">أسئلة متكررة</h2>
      <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200">
        {c.faq.map((f, i) => (
          <details key={i} className="group p-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-bold text-ink">
              {f.q}
              <span className="text-brand transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="mt-2 leading-relaxed text-slate-600">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
