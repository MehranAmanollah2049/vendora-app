// Email templates (PRD §4.19, board `Email`): each returns a subject, an HTML
// body and a plain-text body in the reader's locale. Tables and inline styles,
// because mail clients drop flexbox, SVG and web fonts; the one <style> block
// only adapts phones. Every value placed in the HTML is escaped.
import { getEnv } from "../config/env.js";
import type { MailMessage } from "./drivers/mail.js";
import { isRtl, localizeDigits, type Locale } from "./locale.js";

type Email = Omit<MailMessage, "to">;

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const TIP: Record<Locale, string> = {
  en: "Vendora will never ask for your password or code by email, phone or chat.",
  fa: "Vendora هیچ‌وقت رمز یا کدتان را با ایمیل، تلفن یا چت نمی‌پرسد.",
  ar: "لن يطلب منك Vendora كلمة المرور أو الرمز عبر البريد أو الهاتف أو الدردشة.",
  ckb: "Vendora هەرگیز بە ئیمەیڵ، تەلەفۆن یان چات داوای وشەی نهێنی یان کۆدەکەت ناکات.",
};

const PRACTICE: Record<Locale, string> = {
  en: "Vendora is a practice marketplace. No real money is charged.",
  fa: "Vendora یک فروشگاه تمرینی است و هیچ پول واقعی جابه‌جا نمی‌شود.",
  ar: "Vendora متجر تدريبي، ولا تُدفع فيه أموال حقيقية.",
  ckb: "Vendora بازاڕێکی ڕاهێنانە و هیچ پارەیەکی ڕاستەقینە وەرناگیرێت.",
};

type Layout = {
  locale: Locale;
  subject: string;
  title: string;
  lead: string;
  /** The content under the lead: trusted HTML, and its plain-text twin. */
  html: string;
  text: string;
  /** Why this email was sent. */
  why: string;
};

const SMALL = "margin:0;font-size:13px;line-height:1.6;color:#5E626A";

/** The one layout: logo row, title, lead, content, security tip, footer. */
function render(email: Layout): Email {
  const { locale, subject, title, lead, why } = email;
  const rtl = isRtl(locale);
  const font = rtl
    ? "Tahoma,'Segoe UI',Arial,sans-serif"
    : "Geist,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const home = escapeHtml(getEnv().APP_URL);
  const icon = escapeHtml(new URL("/apple-icon", getEnv().APP_URL).href);

  const html = `<!doctype html>
<html lang="${locale}" dir="${rtl ? "rtl" : "ltr"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(subject)}</title>
<style>
@media (max-width:600px){
.em-page{padding:16px 0 32px !important}
.em-card{border-radius:0 !important;border-left:0 !important;border-right:0 !important}
.em-top{padding:18px 20px !important}
.em-body{padding:24px 20px !important}
.em-title{font-size:22px !important}
.em-digit{width:38px !important;height:50px !important;font-size:22px !important}
.em-gap{width:4px !important}
}
</style>
</head>
<body style="margin:0;padding:0;background:#F6F6F7">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F6F7;font-family:${font};color:#0F1012"><tr><td class="em-page" align="center" style="padding:32px 16px 40px">
<table role="presentation" class="em-card" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid #EBEBED;border-radius:16px;border-collapse:separate;text-align:${rtl ? "right" : "left"}">
<tr><td class="em-top" style="padding:22px 32px;border-bottom:1px solid #EBEBED">
<a href="${home}" style="color:#0F1012;text-decoration:none"><img src="${icon}" width="32" height="32" alt="" style="width:32px;height:32px;border-radius:10px;background:#D61F3A;vertical-align:middle">&nbsp;&nbsp;<span style="font-size:22px;font-weight:700;letter-spacing:-0.04em;vertical-align:middle">vendora</span></a>
</td></tr>
<tr><td class="em-body" style="padding:32px 32px 28px">
<h1 class="em-title" style="margin:0 0 16px;font-size:26px;line-height:1.2;font-weight:700">${escapeHtml(title)}</h1>
<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#33363C">${escapeHtml(lead)}</p>
${email.html}
<p style="margin:16px 0 0;padding:12px 14px;border-radius:10px;background:#F6F6F7;font-size:13px;line-height:1.5;color:#5E626A">${escapeHtml(TIP[locale])}</p>
</td></tr>
</table>
<p style="max-width:544px;margin:18px auto 0;font-size:12px;line-height:1.6;color:#8A8E96;text-align:center">${escapeHtml(why)}<br>${escapeHtml(PRACTICE[locale])}</p>
</td></tr></table>
</body>
</html>`;

  const text = [title, lead, email.text, TIP[locale], why, PRACTICE[locale]];
  return { subject, html, text: text.join("\n\n") };
}

const SIGN_IN_CODE: Record<
  Locale,
  Record<"subject" | "title" | "lead" | "fine" | "why", string>
> = {
  en: {
    subject: "{code} is your Vendora sign-in code",
    title: "Your sign-in code",
    lead: "Enter this code on Vendora to finish signing in to your account.",
    fine: "This code expires in 10 minutes and works once. Didn't try to sign in? You can ignore this email; your account is safe.",
    why: "You get this email because someone tried to sign in with this address.",
  },
  fa: {
    subject: "کد ورود شما به Vendora: {code}",
    title: "کد ورود شما",
    lead: "برای ورود به حسابتان، این کد را در Vendora وارد کنید.",
    fine: "این کد تا ۱۰ دقیقه اعتبار دارد و فقط یک‌بار کار می‌کند. شما نبودید؟ این ایمیل را نادیده بگیرید؛ حسابتان امن است.",
    why: "این ایمیل را گرفتید چون کسی خواست با این نشانی وارد شود.",
  },
  ar: {
    subject: "رمز دخولك إلى Vendora: {code}",
    title: "رمز دخولك",
    lead: "أدخل هذا الرمز في Vendora لإكمال الدخول إلى حسابك.",
    fine: "ينتهي الرمز بعد ۱۰ دقائق ويعمل مرة واحدة. لم تحاول الدخول؟ تجاهل هذه الرسالة، فحسابك آمن.",
    why: "وصلتك هذه الرسالة لأن أحدًا حاول الدخول بهذا البريد.",
  },
  ckb: {
    subject: "کۆدی چوونەژوورەوەت بۆ Vendora: {code}",
    title: "کۆدی چوونەژوورەوەت",
    lead: "ئەم کۆدە لە Vendora بنووسە بۆ تەواوکردنی چوونەژوورەوە.",
    fine: "ئەم کۆدە دوای ۱۰ خولەک بەسەردەچێت و تەنها یەک جار کار دەکات. تۆ نەبوویت؟ ئەم ئیمەیڵە پشتگوێ بخە؛ هەژمارەکەت پارێزراوە.",
    why: "ئەم ئیمەیڵەت بۆ هات چونکە کەسێک ویستی بەم ناونیشانە بچێتە ژوورەوە.",
  },
};

/** The Sign-in code that finishes a password sign-in (PRD §5). */
export function signInCodeEmail(code: string, locale: Locale): Email {
  const copy = SIGN_IN_CODE[locale];
  const shown = localizeDigits(code, locale);
  const digit = (d: string) =>
    `<td class="em-digit" align="center" style="width:44px;height:56px;background:#FFFFFF;border:1px solid #E2E3E6;border-radius:10px;font-size:24px;font-weight:700">${d}</td>`;
  const digits = [...shown].map(digit);
  const gap = `<td class="em-gap" style="width:10px"></td>`;

  return render({
    locale,
    subject: copy.subject.replace("{code}", shown),
    title: copy.title,
    lead: copy.lead,
    // Digits read left to right in every locale.
    html: `<table role="presentation" dir="ltr" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;background:#F6F6F7;border-radius:12px"><tr><td align="center" style="padding:12px 0"><table role="presentation" cellpadding="0" cellspacing="8" style="border-collapse:separate"><tr>${digits.slice(0, 3).join("")}${gap}${digits.slice(3).join("")}</tr></table></td></tr></table>
<p style="${SMALL}">${escapeHtml(copy.fine)}</p>`,
    text: `${shown}\n\n${copy.fine}`,
    why: copy.why,
  });
}
