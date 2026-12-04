import Link from "next/link";

export function PageHeaderStatic({ title, back }: { title: string; back?: string }) {
  return (
    <div className="mb-5 flex items-center gap-3">
      {back && <Link href={back} className="size-9 grid place-items-center rounded-lg border border-stone-300 bg-white">→</Link>}
      <h1 className="text-xl font-extrabold">{title}</h1>
    </div>
  );
}
