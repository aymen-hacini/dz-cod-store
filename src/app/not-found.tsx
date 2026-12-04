import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex-1 grid place-items-center px-4 py-24 text-center">
      <div>
        <div className="text-6xl font-extrabold text-stone-300">404</div>
        <h1 className="mt-3 text-xl font-bold">الصفحة غير موجودة</h1>
        <Link href="/" className="mt-6 inline-block rounded-xl bg-stone-900 px-5 py-2.5 text-white font-bold">العودة للرئيسية</Link>
      </div>
    </div>
  );
}
