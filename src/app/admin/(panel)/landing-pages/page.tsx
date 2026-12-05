"use client";
import { useCallback, useEffect, useState } from "react";
import { OfferFlags } from "@/components/admin/OfferFlags";
import { api } from "@/components/admin/api";
import { Button, Card, Empty, Input, Label, Modal, PageHeader, Select, Spinner, Textarea, Toggle, cx, useToast } from "@/components/admin/ui";
import { ImagesInput } from "@/components/admin/ImagesInput";
import { PixelFields, PixelTestButton, type PixelValue } from "@/components/admin/PixelFields";

type Offer = { qty: number; price: number; label?: string };
type Content = {
  subheadline?: string;
  hook?: string;
  benefits?: { title: string; text: string }[];
  problem?: string;
  solution?: string;
  howToUse?: string[];
  reviews?: { name: string; wilaya: string; text: string }[];
  faq?: { q: string; a: string }[];
  guarantee?: string;
  urgency?: string;
  cta?: string;
};
type Row = { id: number; slug: string; title: string; productId: number; productName: string | null; active: boolean; orders: number };
type Full = { id?: number; slug?: string; title: string; productId: number | ""; headline: string | null; images: string[]; offers: Offer[] | null; content: Content; pixels: PixelValue; active: boolean };

const ANGLES = [
  { id: "benefits", label: "الفوائد والنتيجة" },
  { id: "problem", label: "مشكل ← حل" },
  { id: "offer", label: "العرض والتخفيض" },
  { id: "gift", label: "هدية" },
  { id: "premium", label: "جودة راقية" },
] as const;

const blank = (productId: number | "" = ""): Full => ({ title: "", productId, headline: "", images: [], offers: null, content: {}, pixels: {}, active: true });

export default function LandingPages() {
  const toast = useToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [products, setProducts] = useState<{ id: number; name: string }[]>([]);
  const [edit, setEdit] = useState<Full | null>(null);
  const [ai, setAi] = useState(false);
  const load = useCallback(() => api<{ items: Row[] }>("/admin/landing-pages").then((r) => setRows(r.items)), []);
  useEffect(() => {
    load();
    api<{ items: { id: number; name: string }[] }>("/admin/products?limit=200").then((r) => setProducts(r.items));
  }, [load]);

  async function save(close = true) {
    if (!edit || !edit.productId) {
      toast("اختر المنتج", "err");
      return false;
    }
    try {
      const body = {
        title: edit.title,
        slug: edit.slug || undefined,
        productId: Number(edit.productId),
        headline: edit.headline || null,
        images: edit.images,
        offers: edit.offers?.length ? edit.offers : null,
        content: edit.content ?? {},
        pixels: edit.pixels ?? {},
        active: edit.active,
      };
      const saved = edit.id
        ? await api<Full>(`/admin/landing-pages/${edit.id}`, { method: "PATCH", json: body })
        : await api<Full>("/admin/landing-pages", { method: "POST", json: body });
      toast("تم الحفظ");
      if (close) setEdit(null);
      else setEdit({ ...edit, id: saved.id, slug: saved.slug });
      load();
      return true;
    } catch (e) {
      toast(e instanceof Error ? e.message : "خطأ", "err");
      return false;
    }
  }

  return (
    <div>
      <PageHeader
        title="صفحات الهبوط"
        subtitle="صفحة بدون قوائم لكل منتج، للإعلانات. لكل صفحة نصوصها وصورها وبكسل خاص بها."
        actions={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setEdit(blank())}>+ صفحة فارغة</Button>
            <Button onClick={() => setAi(true)}>✨ إنشاء بالذكاء الاصطناعي</Button>
          </div>
        }
      />
      <Card>
        {!rows ? <Spinner /> : rows.length === 0 ? <Empty>لا توجد صفحات بعد. اضغط «إنشاء بالذكاء الاصطناعي» واختر منتجا، وتُكتب لك الصفحة بالدارجة في أقل من دقيقة.</Empty> : (
          <div className="divide-y divide-slate-100">
            {rows.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                <div className="flex-1 min-w-48">
                  <div className="font-bold">{r.title} {!r.active && <span className="text-xs text-slate-400">(متوقفة)</span>}</div>
                  <div className="text-xs text-slate-500">{r.productName} · {r.orders} طلب</div>
                </div>
                <a href={`/lp/${r.slug}`} target="_blank" className="text-xs underline num" dir="ltr">/lp/{r.slug}</a>
                <Button size="sm" variant="secondary" onClick={() => navigator.clipboard.writeText(`${location.origin}/lp/${r.slug}`).then(() => toast("تم نسخ الرابط"))}>نسخ الرابط</Button>
                <Button size="sm" variant="secondary" onClick={async () => { const f = await api<Full>(`/admin/landing-pages/${r.id}`); setEdit({ ...f, content: f.content ?? {}, pixels: f.pixels ?? {} }); }}>تعديل</Button>
                <Button size="sm" variant="ghost" onClick={async () => { if (confirm("حذف؟")) { await api(`/admin/landing-pages/${r.id}`, { method: "DELETE" }); load(); } }}>حذف</Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <AiModal open={ai} products={products} onClose={() => setAi(false)} onDone={(draft) => { setAi(false); setEdit(draft); }} />

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "تعديل الصفحة" : "صفحة هبوط جديدة"} wide>
        {edit && <Editor edit={edit} setEdit={setEdit} products={products} save={save} />}
      </Modal>
    </div>
  );
}

function AiModal({ open, products, onClose, onDone }: { open: boolean; products: { id: number; name: string }[]; onClose: () => void; onDone: (f: Full) => void }) {
  const toast = useToast();
  const [productId, setProductId] = useState<number | "">("");
  const [angle, setAngle] = useState<(typeof ANGLES)[number]["id"]>("benefits");
  const [notes, setNotes] = useState("");
  const [reviews, setReviews] = useState(true);
  const [withImages, setWithImages] = useState(true);
  const [withText, setWithText] = useState(true);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<string | null>(null);
  async function run() {
    if (!productId) return toast("اختر المنتج", "err");
    setBusy(true);
    setStage("جار كتابة النصوص...");
    try {
      const r = await api<{ title: string; slug: string; productId: number; headline: string; content: Content; visuals: { role: string; scene: string; overlay: string }[] }>("/admin/landing-pages/ai", {
        method: "POST",
        json: { productId, angle, notes: notes.trim() || undefined, reviews },
      });
      let images: string[] = [];
      if (withImages && r.visuals?.length) {
        // one request per poster, in parallel: each takes 10-30 s
        let done = 0;
        setStage(`جار تصميم الصور 0/${r.visuals.length}...`);
        const results = await Promise.allSettled(
          r.visuals.map((visual) =>
            api<{ url: string }>("/admin/landing-pages/ai/image", { method: "POST", json: { productId, visual, withText } }).finally(() => {
              done++;
              setStage(`جار تصميم الصور ${done}/${r.visuals.length}...`);
            }),
          ),
        );
        images = results.flatMap((x) => (x.status === "fulfilled" ? [x.value.url] : []));
        const failed = results.find((x): x is PromiseRejectedResult => x.status === "rejected");
        if (failed && !images.length) toast(`النصوص جاهزة لكن الصور لم تنجح: ${failed.reason instanceof Error ? failed.reason.message : ""}`, "err");
        else if (failed) toast(`تم تصميم ${images.length} من ${r.visuals.length} صور`, "err");
      }
      toast(images.length ? "جاهزة! راجع النصوص والصور ثم احفظ" : "جاهزة! راجع النصوص ثم احفظ");
      onDone({ ...blank(r.productId), title: r.title, slug: r.slug, headline: r.headline, content: r.content, images });
    } catch (e) {
      toast(e instanceof Error ? e.message : "خطأ", "err");
    } finally {
      setBusy(false);
      setStage(null);
    }
  }
  return (
    <Modal open={open} onClose={() => !busy && onClose()} title="إنشاء صفحة هبوط بالذكاء الاصطناعي">
      <div className="space-y-4">
        <Label label="المنتج">
          <Select value={productId} onChange={(e) => setProductId(e.target.value ? Number(e.target.value) : "")}>
            <option value="">اختر</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Label>
        <div>
          <span className="mb-1 block text-xs font-bold text-slate-600">زاوية البيع</span>
          <div className="flex flex-wrap gap-2">
            {ANGLES.map((a) => (
              <button key={a.id} type="button" onClick={() => setAngle(a.id)} className={cx("rounded-full border px-3 py-1.5 text-sm font-bold", angle === a.id ? "border-brand bg-brand text-white" : "border-slate-200 hover:bg-slate-50")}>{a.label}</button>
            ))}
          </div>
        </div>
        <Label label="ملاحظات للكاتب (اختياري)" hint="لمن المنتج؟ ما الذي يميزه؟ العرض الحالي؟ كلما كانت التفاصيل أوضح كانت الصفحة أقوى.">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="مثال: للأمهات، يركز على الجودة التركية، عرض 2 قطع بـ 4500 دج هذا الأسبوع" />
        </Label>
        <Toggle checked={reviews} onChange={setReviews} label="أضف آراء زبائن (تقدر تعدلها أو تحذفها)" />
        <Toggle checked={withImages} onChange={setWithImages} label="صمم 4 صور إعلانية عمودية 9:16 من صور المنتج" />
        {withImages && <Toggle checked={withText} onChange={setWithText} label="اكتب عبارات قصيرة بالعربية على الصور" />}
        <p className="text-xs text-slate-500">يقرأ وصف المنتج وصوره ويكتب العنوان، الفوائد، المشكل والحل، طريقة الاستعمال، الأسئلة المتكررة والضمان بالدارجة الجزائرية{withImages ? "، ثم يصمم صورا بنفس المنتج بأسلوب Canva بألوان متجرك" : ""}. تأخذ العملية من 30 ثانية إلى دقيقتين.</p>
        <Button className="w-full" loading={busy} onClick={run}>{busy ? stage ?? "جار العمل..." : "✨ أنشئ الصفحة"}</Button>
      </div>
    </Modal>
  );
}

function Editor({ edit, setEdit, products, save }: { edit: Full; setEdit: (f: Full) => void; products: { id: number; name: string }[]; save: (close?: boolean) => Promise<boolean> }) {
  const [tab, setTab] = useState<"main" | "text" | "pixels">(edit.content && Object.keys(edit.content).length ? "text" : "main");
  const c = edit.content ?? {};
  const setC = (v: Partial<Content>) => setEdit({ ...edit, content: { ...c, ...v } });
  return (
    <div className="space-y-4">
      <div className="flex gap-1 rounded-xl bg-slate-100 p-1 text-sm font-bold">
        {([["main", "الأساسيات والصور"], ["text", "نصوص الصفحة"], ["pixels", "البكسل"]] as const).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setTab(k)} className={cx("flex-1 rounded-lg py-2", tab === k ? "bg-white shadow-sm" : "text-slate-500")}>{l}</button>
        ))}
      </div>

      {tab === "main" && (
        <div className="space-y-3">
          <div className="grid sm:grid-cols-2 gap-3">
            <Label label="اسم الصفحة"><Input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></Label>
            <Label label="الرابط (slug)" hint="مثال: quran-60hizb"><Input dir="ltr" value={edit.slug ?? ""} onChange={(e) => setEdit({ ...edit, slug: e.target.value })} /></Label>
            <Label label="المنتج">
              <Select value={edit.productId} onChange={(e) => setEdit({ ...edit, productId: e.target.value ? Number(e.target.value) : "" })}>
                <option value="">اختر</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
            </Label>
            <Label label="العنوان الرئيسي"><Input value={edit.headline ?? ""} onChange={(e) => setEdit({ ...edit, headline: e.target.value })} /></Label>
          </div>
          <Label label="الصور" hint="الصورة الأولى في الأعلى، والباقي بين أقسام الصفحة. إذا تركتها فارغة تستعمل صور المنتج"><ImagesInput tall value={edit.images} onChange={(v) => setEdit({ ...edit, images: v })} /></Label>
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-600">عروض خاصة بهذه الصفحة (اختياري)</span>
              <Button size="sm" variant="secondary" onClick={() => setEdit({ ...edit, offers: [...(edit.offers ?? []), { qty: (edit.offers?.length ?? 0) + 1, price: 0, label: "" }] })}>+ عرض</Button>
            </div>
            {(edit.offers ?? []).map((o, i) => (
              <div key={i} className="grid grid-cols-[70px_1fr_1fr_auto] gap-2 mb-2">
                <Input type="number" min={1} value={o.qty} onChange={(e) => setEdit({ ...edit, offers: edit.offers!.map((x, j) => (j === i ? { ...x, qty: Number(e.target.value) } : x)) })} />
                <Input type="number" placeholder="السعر" value={o.price} onChange={(e) => setEdit({ ...edit, offers: edit.offers!.map((x, j) => (j === i ? { ...x, price: Number(e.target.value) } : x)) })} />
                <Input placeholder="العنوان" value={o.label ?? ""} onChange={(e) => setEdit({ ...edit, offers: edit.offers!.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
                <Button variant="ghost" onClick={() => setEdit({ ...edit, offers: edit.offers!.filter((_, j) => j !== i) })}>✕</Button>
                <OfferFlags offers={edit.offers!} i={i} onChange={(v) => setEdit({ ...edit, offers: v })} />
              </div>
            ))}
          </div>
          <Toggle checked={edit.active} onChange={(v) => setEdit({ ...edit, active: v })} label="الصفحة مفعلة" />
        </div>
      )}

      {tab === "text" && (
        <div className="space-y-3">
          <Label label="العنوان الرئيسي"><Input value={edit.headline ?? ""} onChange={(e) => setEdit({ ...edit, headline: e.target.value })} /></Label>
          <Label label="تحت العنوان"><Textarea className="min-h-16" value={c.subheadline ?? ""} onChange={(e) => setC({ subheadline: e.target.value })} /></Label>
          <Label label="الفقرة الافتتاحية"><Textarea className="min-h-16" value={c.hook ?? ""} onChange={(e) => setC({ hook: e.target.value })} /></Label>
          <PairList label="الفوائد" items={c.benefits ?? []} a="title" b="text" aLabel="الفائدة" bLabel="الشرح" onChange={(benefits) => setC({ benefits })} />
          <div className="grid sm:grid-cols-2 gap-3">
            <Label label="المشكل"><Textarea value={c.problem ?? ""} onChange={(e) => setC({ problem: e.target.value })} /></Label>
            <Label label="الحل"><Textarea value={c.solution ?? ""} onChange={(e) => setC({ solution: e.target.value })} /></Label>
          </div>
          <Label label="طريقة الاستعمال" hint="خطوة في كل سطر">
            <Textarea value={(c.howToUse ?? []).join("\n")} onChange={(e) => setC({ howToUse: e.target.value.split("\n") })} onBlur={(e) => setC({ howToUse: e.target.value.split("\n").map((s) => s.trim()).filter(Boolean) })} />
          </Label>
          <ReviewList items={c.reviews ?? []} onChange={(reviews) => setC({ reviews })} />
          <PairList label="أسئلة متكررة" items={c.faq ?? []} a="q" b="a" aLabel="السؤال" bLabel="الجواب" onChange={(faq) => setC({ faq })} />
          <div className="grid sm:grid-cols-2 gap-3">
            <Label label="نص الاستعجال"><Input value={c.urgency ?? ""} onChange={(e) => setC({ urgency: e.target.value })} /></Label>
            <Label label="نص زر الطلب"><Input value={c.cta ?? ""} onChange={(e) => setC({ cta: e.target.value })} placeholder="اطلب الآن" /></Label>
          </div>
          <Label label="الضمان والطمأنة"><Textarea className="min-h-16" value={c.guarantee ?? ""} onChange={(e) => setC({ guarantee: e.target.value })} /></Label>
        </div>
      )}

      {tab === "pixels" && (
        <div className="space-y-3">
          <PixelFields
            value={edit.pixels ?? {}}
            onChange={(pixels) => setEdit({ ...edit, pixels })}
            fallbackNote="بكسل هذه الصفحة فقط. اتركه فارغا لاستعمال بكسل المنتج، وإذا لم يكن للمنتج بكسل يُستعمل البكسل العام."
          />
          {edit.id && <PixelTestButton landingPageId={edit.id} productId={edit.productId || undefined} before={() => save(false)} />}
        </div>
      )}

      <div className="flex gap-2">
        <Button className="flex-1" onClick={() => save(true)}>حفظ</Button>
        {edit.id && edit.slug && <a href={`/lp/${edit.slug}`} target="_blank" className="inline-flex h-10 items-center rounded-lg border border-slate-200 px-4 text-sm font-bold hover:bg-slate-50">معاينة ↗</a>}
      </div>
    </div>
  );
}

function PairList<A extends string, B extends string>({ label, items, a, b, aLabel, bLabel, onChange }: { label: string; items: Record<A | B, string>[]; a: A; b: B; aLabel: string; bLabel: string; onChange: (v: Record<A | B, string>[]) => void }) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-bold text-slate-600">{label}</span>
        <Button size="sm" variant="secondary" onClick={() => onChange([...items, { [a]: "", [b]: "" } as Record<A | B, string>])}>+ إضافة</Button>
      </div>
      <div className="space-y-2">
        {items.map((it, i) => (
          <div key={i} className="grid grid-cols-[1fr_2fr_auto] gap-2">
            <Input placeholder={aLabel} value={it[a]} onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, [a]: e.target.value } : x)))} />
            <Input placeholder={bLabel} value={it[b]} onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, [b]: e.target.value } : x)))} />
            <Button variant="ghost" onClick={() => onChange(items.filter((_, j) => j !== i))}>✕</Button>
          </div>
        ))}
      </div>
    </div>
  );
}

function ReviewList({ items, onChange }: { items: { name: string; wilaya: string; text: string }[]; onChange: (v: { name: string; wilaya: string; text: string }[]) => void }) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-bold text-slate-600">آراء الزبائن</span>
        <Button size="sm" variant="secondary" onClick={() => onChange([...items, { name: "", wilaya: "", text: "" }])}>+ إضافة</Button>
      </div>
      <div className="space-y-2">
        {items.map((it, i) => (
          <div key={i} className="grid grid-cols-[1fr_1fr_2fr_auto] gap-2">
            <Input placeholder="الاسم" value={it.name} onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
            <Input placeholder="الولاية" value={it.wilaya} onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, wilaya: e.target.value } : x)))} />
            <Input placeholder="الرأي" value={it.text} onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />
            <Button variant="ghost" onClick={() => onChange(items.filter((_, j) => j !== i))}>✕</Button>
          </div>
        ))}
      </div>
    </div>
  );
}
