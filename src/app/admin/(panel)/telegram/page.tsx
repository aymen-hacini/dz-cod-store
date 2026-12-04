"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/admin/api";
import { Button, Card, Input, Label, PageHeader, Spinner, Toggle, useToast } from "@/components/admin/ui";
import { Steps, TestButton, useIntegrations } from "@/components/admin/integrations";

type Bot = { username: string; fromEnv: boolean } | null;

export default function Telegram() {
  const { data, setData, save } = useIntegrations();
  const toast = useToast();
  const [bot, setBot] = useState<Bot | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const loadBot = () => api<{ bot: Bot }>("/admin/integrations/telegram").then((r) => setBot(r.bot)).catch(() => setBot(null));
  useEffect(() => {
    loadBot();
  }, []);
  if (!data || bot === undefined) return <Spinner />;
  const tg = data.telegram;
  const set = (v: Partial<typeof tg>) => setData({ ...data, telegram: { ...tg, ...v } });

  async function detect() {
    setDetecting(true);
    try {
      const r = await api<{ chatId: string; name: string }>("/admin/integrations/telegram", { method: "POST" });
      setData({ ...data!, telegram: { ...tg, chatId: r.chatId, enabled: true } });
      toast(`تم الربط مع ${r.name || r.chatId} ✓`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "خطأ", "err");
    } finally {
      setDetecting(false);
    }
  }

  const botLink = bot ? `https://t.me/${bot.username}` : null;

  return (
    <div className="max-w-3xl space-y-4">
      <PageHeader title="إشعارات تيليغرام" subtitle="تصلك رسالة على تيليغرام مع كل طلب جديد" />

      <Card className="p-4 space-y-4">
        {bot ? (
          <>
            <Steps
              items={[
                <>
                  افتح بوت المتجر{" "}
                  <a className="font-bold text-brand" href={botLink!} target="_blank" rel="noreferrer" dir="ltr">@{bot.username}</a>{" "}
                  واضغط <b dir="ltr">Start</b>. (لإشعار فريقك كله: أضف البوت إلى مجموعة وأرسل فيها أي رسالة.)
                </>,
                <>اضغط زر «ربط تلقائي» أدناه، أو الصق معرف المحادثة يدويا.</>,
              ]}
            />
            <div className="flex flex-wrap gap-2">
              <Button loading={detecting} onClick={detect}>ربط تلقائي</Button>
              {botLink && <a href={botLink} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center rounded-lg border border-slate-300 px-4 text-sm font-bold">فتح البوت</a>}
            </div>
          </>
        ) : (
          <>
            <h2 className="font-extrabold">إنشاء البوت (مرة واحدة)</h2>
            <Steps
              items={[
                <>في تيليغرام افتح <a className="font-bold text-brand" href="https://t.me/BotFather" target="_blank" rel="noreferrer" dir="ltr">@BotFather</a> وأرسل <b dir="ltr">/newbot</b>، ثم اختر اسما واسم مستخدم ينتهي بـ <b dir="ltr">bot</b>.</>,
                <>انسخ التوكن الذي يعطيك إياه BotFather والصقه هنا ثم احفظ.</>,
              ]}
            />
            {tg.botToken && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">تعذر التحقق من التوكن المحفوظ. تأكد أنك نسخته كاملا من BotFather.</p>}
            <Label label="توكن البوت"><Input dir="ltr" value={tg.botToken} onChange={(e) => set({ botToken: e.target.value.trim() })} placeholder="123456789:AA..." /></Label>
            <Button loading={saving} onClick={async () => { setSaving(true); if (await save("telegram", tg)) await loadBot(); setSaving(false); }}>حفظ التوكن</Button>
          </>
        )}
      </Card>

      {(bot || tg.botToken) && (
        <Card className="p-4 space-y-4">
          <Toggle checked={tg.enabled} onChange={(v) => set({ enabled: v })} label={tg.enabled ? "الإشعارات مفعلة" : "الإشعارات غير مفعلة"} />
          <Label label="معرف المحادثة (Chat ID)" hint="يُملأ تلقائيا بزر «ربط تلقائي». يمكنك أيضا الحصول عليه من @userinfobot.">
            <Input dir="ltr" value={tg.chatId} onChange={(e) => set({ chatId: e.target.value.trim() })} placeholder="123456789" />
          </Label>
          <div className="flex flex-wrap gap-2">
            <Button loading={saving} onClick={async () => { setSaving(true); await save("telegram", { ...tg, botToken: bot?.fromEnv ? "" : tg.botToken }); setSaving(false); }}>حفظ</Button>
            <TestButton target="telegram" label="إرسال رسالة تجربة" />
          </div>
        </Card>
      )}
    </div>
  );
}
