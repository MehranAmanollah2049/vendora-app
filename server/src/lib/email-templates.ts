// Email templates (PRD §4.19, board `Email`): each returns a subject, an HTML
// body and a plain-text body in the reader's locale. Tables and inline styles,
// because mail clients drop flexbox, SVG and web fonts; the one <style> block
// only adapts phones. Every value placed in the HTML is escaped.
import { getEnv } from "../config/env.js";
import type { MailMessage } from "./drivers/mail.js";
import {
  isRtl,
  localize,
  localePath,
  localizeDigits,
  type L10n,
  type Locale,
} from "./locale.js";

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
  /** Order emails: a "Notification settings" link in the footer, and no
   * security tip. */
  settings?: { label: string; url: string };
};

const SMALL = "margin:0;font-size:13px;line-height:1.6;color:#5E626A";

/** The one layout: logo row, title, lead, content, security tip, footer. */
function render(email: Layout): Email {
  const { locale, subject, title, lead, why, settings } = email;
  const tip = settings
    ? ""
    : `<p style="margin:16px 0 0;padding:12px 14px;border-radius:10px;background:#F6F6F7;font-size:13px;line-height:1.5;color:#5E626A">${escapeHtml(TIP[locale])}</p>`;
  const settingsLink = settings
    ? `<br><a href="${escapeHtml(settings.url)}" style="color:#5E626A;text-decoration:none;font-weight:500">${escapeHtml(settings.label)}</a>`
    : "";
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
.em-btn{display:block !important;text-align:center}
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
${tip}
</td></tr>
</table>
<p style="max-width:544px;margin:18px auto 0;font-size:12px;line-height:1.6;color:#8A8E96;text-align:center">${escapeHtml(why)}${settingsLink}<br>${escapeHtml(PRACTICE[locale])}</p>
</td></tr></table>
</body>
</html>`;

  const text = [
    title,
    lead,
    email.text,
    ...(settings ? [] : [TIP[locale]]),
    why,
    ...(settings ? [`${settings.label}: ${settings.url}`] : []),
    PRACTICE[locale],
  ];
  return { subject, html, text: text.join("\n\n") };
}

type Copy = Record<
  Locale,
  Record<"subject" | "title" | "lead" | "fine" | "why", string>
>;

const SIGN_IN_CODE: Copy = {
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

const SIGN_UP_CODE: Copy = {
  en: {
    subject: "{code} is your Vendora sign-up code",
    title: "Your sign-up code",
    lead: "Enter this code on Vendora to finish creating your account.",
    fine: "This code expires in 10 minutes and works once. Didn't sign up? You can ignore this email; no account is created without the code.",
    why: "You get this email because someone tried to sign up with this address.",
  },
  fa: {
    subject: "کد ثبت‌نام شما در Vendora: {code}",
    title: "کد ثبت‌نام شما",
    lead: "برای ساختن حسابتان، این کد را در Vendora وارد کنید.",
    fine: "این کد تا ۱۰ دقیقه اعتبار دارد و فقط یک‌بار کار می‌کند. شما نبودید؟ این ایمیل را نادیده بگیرید؛ بدون این کد حسابی ساخته نمی‌شود.",
    why: "این ایمیل را گرفتید چون کسی خواست با این نشانی ثبت‌نام کند.",
  },
  ar: {
    subject: "رمز تسجيلك في Vendora: {code}",
    title: "رمز تسجيلك",
    lead: "أدخل هذا الرمز في Vendora لإكمال إنشاء حسابك.",
    fine: "ينتهي الرمز بعد ۱۰ دقائق ويعمل مرة واحدة. لم تسجّل؟ تجاهل هذه الرسالة، فلن يُنشأ حساب بدون الرمز.",
    why: "وصلتك هذه الرسالة لأن أحدًا حاول التسجيل بهذا البريد.",
  },
  ckb: {
    subject: "کۆدی خۆتۆمارکردنت لە Vendora: {code}",
    title: "کۆدی خۆتۆمارکردنت",
    lead: "ئەم کۆدە لە Vendora بنووسە بۆ تەواوکردنی دروستکردنی هەژمارەکەت.",
    fine: "ئەم کۆدە دوای ۱۰ خولەک بەسەردەچێت و تەنها یەک جار کار دەکات. تۆ نەبوویت؟ ئەم ئیمەیڵە پشتگوێ بخە؛ بەبێ کۆدەکە هیچ هەژمارێک دروست ناکرێت.",
    why: "ئەم ئیمەیڵەت بۆ هات چونکە کەسێک ویستی بەم ناونیشانە خۆی تۆمار بکات.",
  },
};

const ACCOUNT_EXISTS: Copy = {
  en: {
    subject: "You already have a Vendora account",
    title: "You already have an account",
    lead: "Someone tried to sign up with your email, but it already has an account. Sign in instead; if you forgot your password, you can reset it there.",
    fine: "Wasn't you? You can ignore this email; nothing changed on your account.",
    why: SIGN_UP_CODE.en.why,
  },
  fa: {
    subject: "شما در Vendora حساب دارید",
    title: "شما از قبل حساب دارید",
    lead: "کسی خواست با ایمیل شما ثبت‌نام کند، ولی با این ایمیل حساب دارید. کافی است وارد شوید؛ اگر رمزتان یادتان رفته، همان‌جا عوضش کنید.",
    fine: "شما نبودید؟ این ایمیل را نادیده بگیرید؛ چیزی در حسابتان عوض نشده.",
    why: SIGN_UP_CODE.fa.why,
  },
  ar: {
    subject: "لديك حساب في Vendora",
    title: "لديك حساب بالفعل",
    lead: "حاول أحدهم التسجيل ببريدك، لكن له حسابًا بالفعل. سجّل الدخول، وإن نسيت كلمة المرور فغيّرها من هناك.",
    fine: "لم تكن أنت؟ تجاهل هذه الرسالة، فلم يتغير شيء في حسابك.",
    why: SIGN_UP_CODE.ar.why,
  },
  ckb: {
    subject: "تۆ هەژمارت لە Vendora هەیە",
    title: "تۆ پێشتر هەژمارت هەیە",
    lead: "کەسێک ویستی بە ئیمەیڵەکەت خۆی تۆمار بکات، بەڵام پێشتر هەژماری هەیە. بچۆ ژوورەوە؛ ئەگەر وشەی نهێنیت لەبیر چووە، لەوێ بیگۆڕە.",
    fine: "تۆ نەبوویت؟ ئەم ئیمەیڵە پشتگوێ بخە؛ هیچ شتێک لە هەژمارەکەت نەگۆڕاوە.",
    why: SIGN_UP_CODE.ckb.why,
  },
};

const PASSWORD_RESET: Copy = {
  en: {
    subject: "Reset your Vendora password",
    title: "Reset your password",
    lead: "We got a request to reset the password for your Vendora account. Tap the button to set a new one.",
    fine: "The link works once, for 30 minutes. Didn't ask for this? Ignore this email; your password stays the same.",
    why: "You get this email because a password reset was asked for this address.",
  },
  fa: {
    subject: "رمز Vendora را عوض کنید",
    title: "رمزتان را عوض کنید",
    lead: "درخواستی برای عوض کردن رمز حسابتان در Vendora گرفتیم. برای گذاشتن رمز تازه، دکمه را بزنید.",
    fine: "این لینک تا ۳۰ دقیقه اعتبار دارد و فقط یک‌بار کار می‌کند. شما نبودید؟ این ایمیل را نادیده بگیرید؛ رمزتان عوض نمی‌شود.",
    why: "این ایمیل را گرفتید چون کسی برای این نشانی درخواست رمز تازه داد.",
  },
  ar: {
    subject: "غيّر كلمة مرورك في Vendora",
    title: "غيّر كلمة المرور",
    lead: "وصلنا طلب لتغيير كلمة مرور حسابك في Vendora. اضغط الزر لتعيين كلمة جديدة.",
    fine: "يعمل الرابط مرة واحدة خلال ۳۰ دقيقة. لم تطلب ذلك؟ تجاهل هذه الرسالة، فلن تتغير كلمة مرورك.",
    why: "وصلتك هذه الرسالة لأن أحدًا طلب تغيير كلمة المرور لهذا البريد.",
  },
  ckb: {
    subject: "وشەی نهێنیت لە Vendora بگۆڕە",
    title: "وشەی نهێنیت بگۆڕە",
    lead: "داواکارییەکمان پێگەیشت بۆ گۆڕینی وشەی نهێنی هەژمارەکەت لە Vendora. دوگمەکە دابگرە بۆ دانانی وشەیەکی نوێ.",
    fine: "بەستەرەکە یەک جار و بۆ ۳۰ خولەک کار دەکات. تۆ داوات نەکرد؟ ئەم ئیمەیڵە پشتگوێ بخە؛ وشەی نهێنیت ناگۆڕێت.",
    why: "ئەم ئیمەیڵەت بۆ هات چونکە داوای گۆڕینی وشەی نهێنی بۆ ئەم ناونیشانە کرا.",
  },
};

const CONFIRM_EMAIL: Copy = {
  en: {
    subject: "Confirm your new email for Vendora",
    title: "Confirm your new email",
    lead: "You asked to change your Vendora sign-in email to this address. Confirm it to finish the change.",
    fine: "The link works once, for 30 minutes. Until you confirm, you still sign in with your old email.",
    why: "You get this email because an email change was asked for your Vendora account.",
  },
  fa: {
    subject: "ایمیل تازه‌تان را در Vendora تأیید کنید",
    title: "ایمیل تازه‌تان را تأیید کنید",
    lead: "خواستید ایمیل ورودتان به Vendora این نشانی شود. برای تمام شدن کار، تأییدش کنید.",
    fine: "این لینک تا ۳۰ دقیقه اعتبار دارد و فقط یک‌بار کار می‌کند. تا تأیید نکنید، با همان ایمیل قبلی وارد می‌شوید.",
    why: "این ایمیل را گرفتید چون برای حسابتان در Vendora تغییر ایمیل درخواست شد.",
  },
  ar: {
    subject: "أكّد بريدك الجديد في Vendora",
    title: "أكّد بريدك الجديد",
    lead: "طلبت تغيير بريد الدخول إلى Vendora إلى هذا العنوان. أكّده لإتمام التغيير.",
    fine: "يعمل الرابط مرة واحدة خلال ۳۰ دقيقة. حتى تؤكّده، تدخل ببريدك القديم.",
    why: "وصلتك هذه الرسالة لأن أحدًا طلب تغيير بريد حسابك في Vendora.",
  },
  ckb: {
    subject: "ئیمەیڵە نوێیەکەت لە Vendora پشتڕاست بکەرەوە",
    title: "ئیمەیڵە نوێیەکەت پشتڕاست بکەرەوە",
    lead: "داوات کرد ئیمەیڵی چوونەژوورەوەت لە Vendora ببێتە ئەم ناونیشانە. پشتڕاستی بکەرەوە بۆ تەواوکردنی گۆڕانەکە.",
    fine: "بەستەرەکە یەک جار و بۆ ۳۰ خولەک کار دەکات. تا پشتڕاستی نەکەیتەوە، بە ئیمەیڵە کۆنەکەت دەچیتە ژوورەوە.",
    why: "ئەم ئیمەیڵەت بۆ هات چونکە داوای گۆڕینی ئیمەیڵی هەژمارەکەت لە Vendora کرا.",
  },
};

const EMAIL_CHANGED: Copy = {
  en: {
    subject: "Your Vendora email was changed",
    title: "Your email was changed",
    lead: "Your Vendora account now signs in with {email}.",
    fine: "Didn't make this change? Someone else may be using your account.",
    why: "You get this email because this address was the sign-in email of a Vendora account.",
  },
  fa: {
    subject: "ایمیل حسابتان در Vendora عوض شد",
    title: "ایمیلتان عوض شد",
    lead: "از این به بعد با {email} وارد حسابتان در Vendora می‌شوید.",
    fine: "این کار را شما نکردید؟ شاید کس دیگری از حسابتان استفاده می‌کند.",
    why: "این ایمیل را گرفتید چون این نشانی، ایمیل ورود یک حساب Vendora بود.",
  },
  ar: {
    subject: "تغيّر بريد حسابك في Vendora",
    title: "تغيّر بريدك",
    lead: "صار الدخول إلى حسابك في Vendora بالبريد {email}.",
    fine: "لم تقم بهذا التغيير؟ ربما يستخدم أحد غيرك حسابك.",
    why: "وصلتك هذه الرسالة لأن هذا العنوان كان بريد الدخول لحساب في Vendora.",
  },
  ckb: {
    subject: "ئیمەیڵی هەژمارەکەت لە Vendora گۆڕدرا",
    title: "ئیمەیڵەکەت گۆڕدرا",
    lead: "لە ئێستاوە بە {email} دەچیتە ژوورەوەی هەژمارەکەت لە Vendora.",
    fine: "تۆ ئەم گۆڕانەت نەکرد؟ لەوانەیە کەسێکی تر هەژمارەکەت بەکاربهێنێت.",
    why: "ئەم ئیمەیڵەت بۆ هات چونکە ئەم ناونیشانە ئیمەیڵی چوونەژوورەوەی هەژمارێکی Vendora بوو.",
  },
};

const CONFIRM: Record<Locale, string> = {
  en: "Confirm email",
  fa: "تأیید ایمیل",
  ar: "تأكيد البريد",
  ckb: "پشتڕاستکردنەوەی ئیمەیڵ",
};

const SET_PASSWORD: Record<Locale, string> = {
  en: "Set a new password",
  fa: "گذاشتن رمز تازه",
  ar: "تعيين كلمة مرور جديدة",
  ckb: "دانانی وشەی نهێنی نوێ",
};

const PASTE_LINK: Record<Locale, string> = {
  en: "Button not working? Paste this link into your browser:",
  fa: "دکمه کار نمی‌کند؟ این لینک را در مرورگرتان باز کنید:",
  ar: "الزر لا يعمل؟ الصق هذا الرابط في متصفحك:",
  ckb: "دوگمەکە کار ناکات؟ ئەم بەستەرە لە وێبگەڕەکەت دابنێ:",
};

const SIGN_IN: Record<Locale, string> = {
  en: "Sign in",
  fa: "ورود",
  ar: "تسجيل الدخول",
  ckb: "چوونەژوورەوە",
};

/** The Sign-in code that finishes a password sign-in (PRD §5). */
export const signInCodeEmail = (code: string, locale: Locale) =>
  codeEmail(SIGN_IN_CODE[locale], code, locale);

/** The code that confirms a sign-up (PRD §5). */
export const signUpCodeEmail = (code: string, locale: Locale) =>
  codeEmail(SIGN_UP_CODE[locale], code, locale);

/** The black main button. */
const button = (label: string, url: string) =>
  `<p style="margin:0 0 16px"><a class="em-btn" href="${escapeHtml(url)}" style="display:inline-block;padding:0 24px;background:#0F1012;color:#FFFFFF;font-size:15px;line-height:48px;font-weight:600;border-radius:10px;text-decoration:none">${escapeHtml(label)}</a></p>`;

/** The link that sets a new password (PRD §5, board `EmailPasswordReset`). */
export const passwordResetEmail = (url: string, locale: Locale) =>
  linkEmail(PASSWORD_RESET[locale], SET_PASSWORD[locale], url, locale);

/** The link that confirms a new sign-in email, sent to that address (PRD
 * §4.19, board `EmailConfirmChange`). */
export const confirmEmailChangeEmail = (url: string, locale: Locale) =>
  linkEmail(CONFIRM_EMAIL[locale], CONFIRM[locale], url, locale);

/** The note to the old address once a change is confirmed (board
 * `AuthEmailChanged`: "We sent a note to your old address"). */
export function emailChangedEmail(newEmail: string, locale: Locale): Email {
  const { fine, lead, ...copy } = EMAIL_CHANGED[locale];
  return render({
    ...copy,
    locale,
    lead: lead.replace("{email}", newEmail),
    html: `<p style="${SMALL}">${escapeHtml(fine)}</p>`,
    text: fine,
  });
}

/** A black button, the fine print and the plain link under it. */
function linkEmail(
  copy: Copy[Locale],
  label: string,
  url: string,
  locale: Locale,
): Email {
  const { fine, ...rest } = copy;
  const link = escapeHtml(url);
  return render({
    ...rest,
    locale,
    html: `${button(label, url)}
<p style="${SMALL};margin-bottom:16px">${escapeHtml(fine)}</p>
<p style="${SMALL}">${escapeHtml(PASTE_LINK[locale])}<br><a href="${link}" dir="ltr" style="color:#C21B34;text-decoration:none;word-break:break-all">${link}</a></p>`,
    text: `${label}: ${url}\n\n${fine}`,
  });
}

/** Sent instead of a code when someone signs up with a taken email (PRD §5). */
export function accountExistsEmail(locale: Locale): Email {
  const { fine, ...copy } = ACCOUNT_EXISTS[locale];
  const path = locale === "en" ? "/login" : `/${locale}/login`;
  const url = new URL(path, getEnv().APP_URL).href;
  return render({
    ...copy,
    locale,
    html: `${button(SIGN_IN[locale], url)}
<p style="${SMALL}">${escapeHtml(fine)}</p>`,
    text: `${SIGN_IN[locale]}: ${url}\n\n${fine}`,
  });
}

function codeEmail(copy: Copy[Locale], code: string, locale: Locale): Email {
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

// Dates and money as the client writes them (`client/lib/numbers.ts`).
const INTL: Record<Locale, string> = {
  en: "en-US",
  fa: "fa-IR-u-nu-arabext-ca-persian",
  ar: "ar-IQ-u-nu-arabext-ca-gregory",
  ckb: "ar-IQ-u-nu-arabext-ca-gregory",
};
const money = (cents: number, locale: Locale) =>
  new Intl.NumberFormat(INTL[locale], {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
const day = (at: Date, locale: Locale) =>
  new Intl.DateTimeFormat(INTL[locale], { dateStyle: "medium" }).format(at);

const SHIPPED: Record<
  Locale,
  Record<
    | "subject"
    | "title"
    | "lead"
    | "leadPart"
    | "why"
    | "total"
    | "track"
    | "qty"
    | "from"
    | "settings",
    string
  > & { steps: [string, string, string, string] }
> = {
  en: {
    subject: "Your order {number} is on the way",
    title: "Your order is on the way",
    lead: "Good news, {name}! {store} shipped your order {number}. It should arrive by {date}.",
    leadPart:
      "Good news, {name}! {store} shipped part of your order {number}. It should arrive by {date}.",
    why: "You get this email because you placed an order on Vendora.",
    total: "Order total",
    track: "Track your order",
    qty: "Qty {qty}",
    from: "from {store}",
    settings: "Notification settings",
    steps: ["Placed", "Paid", "Shipped", "Delivered"],
  },
  fa: {
    subject: "سفارش {number} در راه است",
    title: "سفارشتان در راه است",
    lead: "خبر خوب، {name}! {store} سفارش {number} را فرستاد. تا {date} به دستتان می‌رسد.",
    leadPart:
      "خبر خوب، {name}! {store} بخشی از سفارش {number} را فرستاد. تا {date} به دستتان می‌رسد.",
    why: "این ایمیل را گرفتید چون در Vendora سفارش داده‌اید.",
    total: "جمع سفارش",
    track: "پیگیری سفارش",
    qty: "تعداد {qty}",
    from: "از {store}",
    settings: "تنظیمات اعلان‌ها",
    steps: ["ثبت شد", "پرداخت شد", "ارسال شد", "تحویل شد"],
  },
  ar: {
    subject: "طلبك {number} في الطريق",
    title: "طلبك في الطريق",
    lead: "خبر سار يا {name}! شحن {store} طلبك {number}. سيصل قبل {date}.",
    leadPart:
      "خبر سار يا {name}! شحن {store} جزءًا من طلبك {number}. سيصل قبل {date}.",
    why: "وصلتك هذه الرسالة لأنك طلبت من Vendora.",
    total: "مجموع الطلب",
    track: "تتبّع طلبك",
    qty: "الكمية {qty}",
    from: "من {store}",
    settings: "إعدادات الإشعارات",
    steps: ["تم الطلب", "تم الدفع", "تم الشحن", "تم التسليم"],
  },
  ckb: {
    subject: "داواکارییەکەت {number} لە ڕێگادایە",
    title: "داواکارییەکەت لە ڕێگادایە",
    lead: "هەواڵی خۆش، {name}! {store} داواکارییەکەت {number}ی نارد. تا {date} دەگات.",
    leadPart:
      "هەواڵی خۆش، {name}! {store} بەشێک لە داواکارییەکەت {number}ی نارد. تا {date} دەگات.",
    why: "ئەم ئیمەیڵەت بۆ هات چونکە لە Vendora داواکاریت کردووە.",
    total: "کۆی داواکاری",
    track: "بەدواداچوونی داواکاری",
    qty: "ژمارە {qty}",
    from: "لە {store}",
    settings: "ڕێکخستنی ئاگادارکردنەوەکان",
    steps: ["تۆمارکرا", "پارەدرا", "نێردرا", "گەیشت"],
  },
};

const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (_, k: string) => values[k] ?? "");

/** "Your order is on the way" (PRD §4.19, board `EmailOrderShipped`): sent
 * when a shipment goes to `sending`. */
export function orderShippedEmail(
  order: {
    name: string;
    store: string;
    number: string;
    orderId: string;
    /** The order has other shipments. */
    partial: boolean;
    arriveBy: Date;
    /** Cents, the whole order. */
    total: number;
    items: {
      title: L10n;
      image: string;
      variantLabel: string;
      unitPrice: number;
      qty: number;
    }[];
  },
  locale: Locale,
): Email {
  const c = SHIPPED[locale];
  const number = order.number;
  const values = {
    name: order.name,
    store: order.store,
    number,
    date: day(order.arriveBy, locale),
  };
  const url = (path: string) =>
    new URL(localePath(locale, path), getEnv().APP_URL).href;
  const track = url(`/account/orders/${order.orderId}`);
  const settings = url("/account/notifications?tab=settings");
  const rows = order.items.map((i) => {
    const sub = [
      i.variantLabel,
      fill(c.qty, { qty: localizeDigits(String(i.qty), locale) }),
      fill(c.from, { store: order.store }),
    ]
      .filter(Boolean)
      .join(" · ");
    return {
      title: localize(i.title, locale),
      sub,
      image: i.image && new URL(i.image, getEnv().APP_URL).href,
      price: money(i.unitPrice * i.qty, locale),
    };
  });
  // The bar: Placed and Paid done, Shipped now, Delivered to come.
  const steps = c.steps
    .map((name, i) => {
      const bar = i === 2 ? "#D61F3A" : i < 2 ? "#0F1012" : "#EBEBED";
      const color = i < 3 ? "#0F1012" : "#8A8E96";
      return `<td width="25%" style="padding-inline-end:4px;vertical-align:top"><div style="height:4px;border-radius:2px;background:${bar}"></div><div style="padding-top:8px;font-size:12px;font-weight:500;color:${color}">${escapeHtml(name)}</div></td>`;
    })
    .join("");
  const items = rows
    .map(
      (r, i) =>
        `<tr><td style="padding:12px 14px;${i ? "border-top:1px solid #EBEBED" : ""}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td width="48" style="width:48px;height:48px;border-radius:10px;background:#F6F6F7">${r.image ? `<img src="${escapeHtml(r.image)}" width="48" height="48" alt="" style="display:block;width:48px;height:48px;border-radius:10px;object-fit:contain">` : ""}</td><td style="padding:0 12px;font-size:14px;font-weight:600">${escapeHtml(r.title)}<br><span style="font-size:13px;font-weight:400;color:#5E626A">${escapeHtml(r.sub)}</span></td><td style="font-size:14px;font-weight:700;white-space:nowrap">${escapeHtml(r.price)}</td></tr></table></td></tr>`,
    )
    .join("");
  const total = money(order.total, locale);
  return render({
    locale,
    subject: fill(c.subject, values),
    title: c.title,
    lead: fill(order.partial ? c.leadPart : c.lead, values),
    html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px" aria-label="${escapeHtml(c.title)}"><tr>${steps}</tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;border:1px solid #EBEBED;border-radius:12px;border-collapse:separate">${items}</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px"><tr><td style="font-size:14px;color:#5E626A">${escapeHtml(c.total)}</td><td style="text-align:${isRtl(locale) ? "left" : "right"};font-size:16px;font-weight:800">${escapeHtml(total)}</td></tr></table>
${button(c.track, track)}`,
    text: [
      ...rows.map((r) => `${r.title} (${r.sub}) ${r.price}`),
      `${c.total}: ${total}`,
      `${c.track}: ${track}`,
    ].join("\n"),
    why: c.why,
    settings: { label: c.settings, url: settings },
  });
}
