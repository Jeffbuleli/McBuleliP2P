import { eq } from "drizzle-orm";
import { getAppAbsoluteUrl } from "@/lib/app-url";
import { getDb, hackathonEditions, hackathonRegistrations } from "@/db";
import { EMAIL_BRAND, logoUrl } from "@/lib/email/config";
import { renderMcBuleliEmail } from "@/lib/email/layout";
import { sendEmail } from "@/lib/email/send";
import {
  HACKATHON_REMINDER_HOURS,
  HACKATHON_VENUE_SILIKIN,
} from "@/lib/hackathon/constants";
import { passPublicUrl } from "@/lib/hackathon/access";
import { payLaterPublicUrl } from "@/lib/hackathon/service";
import {
  HACKATHON_DATES_LABEL_EN,
  HACKATHON_DATES_LABEL_FR,
  hackathonPackLabel,
} from "@/lib/hackathon/event-content";
import {
  isNov26Edition,
  nov26DateLabel,
  nov26PackLabel,
  nov26ScheduleLabel,
  nov26VenueLabel,
} from "@/lib/nov26/email-copy";
import { getNov26GoogleMeetUrl } from "@/lib/nov26/content";
import {
  nov26FormationSecurityBlurb,
  renderNov26MeetAccessEmailHtml,
  renderNov26ParticipantAwarenessHtml,
} from "@/lib/nov26/meet-email-card";

/** Always https absolute - never path-only (breaks mail clients as http:///…). */
function absolutePayUrl(token: string): string {
  const url = payLaterPublicUrl(token);
  if (/^https?:\/\//i.test(url)) return url;
  return getAppAbsoluteUrl(`/hackathon/pay/${encodeURIComponent(token)}`);
}

function venueLabel(edition: { venue: string | null; city: string } | null | undefined) {
  const venue = edition?.venue?.trim();
  if (venue && !/confirmer|tbd|tba|à définir/i.test(venue)) {
    return `${venue}, ${edition?.city ?? "Kinshasa"}`;
  }
  return `${HACKATHON_VENUE_SILIKIN}, Kinshasa`;
}

function dateLabel(isFr: boolean) {
  return isFr ? HACKATHON_DATES_LABEL_FR : HACKATHON_DATES_LABEL_EN;
}

/** QR ticket/badge card with McBuleli logo centered (baked into QR + email-safe card). */
export function renderHackathonTicketQrCardHtml(args: {
  ticketUrl: string;
  ticketCode: string;
  isFr: boolean;
  /** Default: Ticket QR / QR ticket */
  heading?: string;
  hint?: string;
}): string {
  const { ticketUrl, ticketCode, isFr } = args;
  const heading =
    args.heading ?? (isFr ? "Ticket QR" : "QR ticket");
  const hint =
    args.hint ??
    (isFr
      ? "Présentez ce QR (ou le code) à l'entrée. Valable toute la journée."
      : "Show this QR (or the code) at the entrance. Valid for the full day.");
  const logo = logoUrl();
  // Bake logo into QR (ecLevel H) so it survives every mail client, including Outlook.
  const qrImg =
    `https://quickchart.io/qr` +
    `?text=${encodeURIComponent(ticketUrl)}` +
    `&size=220` +
    `&margin=2` +
    `&dark=305f33` +
    `&light=ffffff` +
    `&ecLevel=H` +
    `&centerImageUrl=${encodeURIComponent(logo)}` +
    `&centerImageSizeRatio=0.24`;

  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${EMAIL_BRAND.white};border:1px solid ${EMAIL_BRAND.border};border-radius:16px;overflow:hidden;">
  <tr>
    <td style="padding:14px 18px 8px;background:${EMAIL_BRAND.mint};border-bottom:1px solid ${EMAIL_BRAND.border};text-align:center;">
      <p style="margin:0;font-size:11px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;color:${EMAIL_BRAND.primary};">${heading}</p>
    </td>
  </tr>
  <tr>
    <td style="padding:22px 18px 8px;text-align:center;background:${EMAIL_BRAND.white};">
      <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 auto;">
        <tr>
          <td style="width:200px;background:${EMAIL_BRAND.mint};border-radius:18px;border:1px solid ${EMAIL_BRAND.border};padding:12px;text-align:center;">
            <img src="${qrImg}" width="176" height="176" alt="QR ${ticketCode}" style="display:block;margin:0 auto;border:0;border-radius:12px;background:${EMAIL_BRAND.white};" />
          </td>
        </tr>
      </table>
      <p style="margin:16px 0 0;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:18px;font-weight:800;letter-spacing:0.08em;color:${EMAIL_BRAND.primary};">${ticketCode}</p>
      <p style="margin:8px 0 0;font-size:12px;line-height:1.45;color:${EMAIL_BRAND.muted};">${hint}</p>
    </td>
  </tr>
  <tr>
    <td style="padding:0 18px 18px;background:${EMAIL_BRAND.white};font-size:0;line-height:0;">&nbsp;</td>
  </tr>
</table>`;
}

export async function sendHackathonReserveEmail(args: {
  registrationId: string;
}): Promise<boolean> {
  const db = getDb();
  const [reg] = await db
    .select()
    .from(hackathonRegistrations)
    .where(eq(hackathonRegistrations.id, args.registrationId))
    .limit(1);
  if (!reg?.paymentToken || reg.paymentStatus !== "reserved") return false;

  const [edition] = await db
    .select()
    .from(hackathonEditions)
    .where(eq(hackathonEditions.id, reg.editionId))
    .limit(1);

  const isFr = reg.locale !== "en";
  const payUrl = absolutePayUrl(reg.paymentToken);
  const editionName = isFr
    ? (edition?.nameFr ?? "McBuleli Hackathon")
    : (edition?.nameEn ?? "McBuleli Hackathon");
  const formation = isNov26Edition(edition);

  const subject = isFr
    ? `Place réservée - ${editionName}`
    : `Seat reserved - ${editionName}`;

  const { html, text } = renderMcBuleliEmail({
    locale: isFr ? "fr" : "en",
    illustration: "verify",
    actionUrl: payUrl,
    copy: {
      subject,
      preheader: formation
        ? isFr
          ? "Place réservée · payez pour accéder à l'espace formation et à Google Meet."
          : "Seat reserved · pay to access the training hub and Google Meet."
        : isFr
          ? "Votre place est pré-réservée. Payez pour recevoir votre ticket QR officiel."
          : "Your seat is reserved. Pay to receive your official QR ticket.",
      title: isFr ? `Bonjour ${reg.firstName}` : `Hi ${reg.firstName}`,
      body: formation
        ? isFr
          ? `Votre pré-inscription à ${editionName} est enregistrée (${nov26ScheduleLabel(true)}). Votre place reste réservée sans date limite. Nous vous rappelons toutes les ${HACKATHON_REMINDER_HOURS} h jusqu'au paiement. Payez ${reg.priceUsd} USD pour ouvrir mcbuleli.com/nov26/espace et recevoir le lien Google Meet.`
          : `Your pre-registration for ${editionName} is saved (${nov26ScheduleLabel(false)}). Your seat stays reserved with no automatic expiry. We email you every ${HACKATHON_REMINDER_HOURS} h until you pay. Pay ${reg.priceUsd} USD to open mcbuleli.com/nov26/espace and get the Google Meet link.`
        : isFr
          ? `Votre pré-inscription à ${editionName} est enregistrée. Votre place est réservée sans expiration automatique. Nous vous rappelons toutes les ${HACKATHON_REMINDER_HOURS} h jusqu'au paiement. Cliquez pour payer (${reg.priceUsd} USD) et recevoir votre ticket QR. Compte McBuleli : utilisez « Mot de passe oublié » sur mcbuleli.org/login si besoin.`
          : `Your pre-registration for ${editionName} is saved. Your seat is held with no automatic expiry. We remind you every ${HACKATHON_REMINDER_HOURS} h until payment is complete. Tap below to pay (${reg.priceUsd} USD) and receive your QR ticket. McBuleli account: use “Forgot password” on mcbuleli.org/login if needed.`,
      cta: isFr ? "Payer mon inscription" : "Pay my registration",
      footerHelp: isFr ? "Besoin d'aide ?" : "Need help?",
      footerContact: isFr ? "Contactez-nous" : "Contact us",
    },
    detailRows: [
      { label: isFr ? "Participant" : "Participant", value: `${reg.firstName} ${reg.lastName}` },
      { label: "Email", value: reg.email },
      { label: isFr ? "Téléphone" : "Phone", value: reg.phone },
      { label: isFr ? "Édition" : "Edition", value: editionName },
      {
        label: isFr ? "Lieu" : "Venue",
        value: formation ? nov26VenueLabel(isFr) : venueLabel(edition),
      },
      {
        label: isFr ? "Date" : "Date",
        value: formation ? nov26DateLabel(isFr) : dateLabel(isFr),
      },
      {
        label: isFr ? "Pack" : "Pack",
        value: formation ? nov26PackLabel(isFr) : hackathonPackLabel(isFr),
      },
      {
        label: isFr ? "Montant" : "Amount",
        value: `${reg.priceUsd} USD`,
      },
    ],
  });

  return sendEmail({ to: reg.email, subject, html, text });
}

export async function sendHackathonHoldReminderEmail(args: {
  registrationId: string;
}): Promise<boolean> {
  const db = getDb();
  const [reg] = await db
    .select()
    .from(hackathonRegistrations)
    .where(eq(hackathonRegistrations.id, args.registrationId))
    .limit(1);
  if (!reg?.paymentToken || reg.paymentStatus !== "reserved") return false;

  const [edition] = await db
    .select()
    .from(hackathonEditions)
    .where(eq(hackathonEditions.id, reg.editionId))
    .limit(1);

  const isFr = reg.locale !== "en";
  const payUrl = absolutePayUrl(reg.paymentToken);
  const editionName = isFr
    ? (edition?.nameFr ?? "McBuleli Hackathon")
    : (edition?.nameEn ?? "McBuleli Hackathon");
  const formation = isNov26Edition(edition);

  const subject = isFr
    ? `Rappel - finalisez votre inscription (${editionName})`
    : `Reminder - complete your registration (${editionName})`;

  const { html, text } = renderMcBuleliEmail({
    locale: isFr ? "fr" : "en",
    illustration: "verify",
    actionUrl: payUrl,
    copy: {
      subject,
      preheader: formation
        ? isFr
          ? "Finalisez le paiement pour rejoindre la formation en ligne."
          : "Complete payment to join the online training."
        : isFr
          ? "Confirmez votre réservation en payant votre inscription."
          : "Confirm your reservation by paying your registration.",
      title: isFr ? `Bonjour ${reg.firstName}` : `Hi ${reg.firstName}`,
      body: formation
        ? isFr
          ? `Rappel ${editionName} : votre place est toujours réservée (sans expiration). Payez ${reg.priceUsd} USD pour accéder à l'espace formation et au lien Google Meet. Rappels toutes les ${HACKATHON_REMINDER_HOURS} h tant que le paiement n'est pas fait.`
          : `Reminder for ${editionName}: your seat is still reserved (no expiry). Pay ${reg.priceUsd} USD to access the training hub and Google Meet link. Reminders every ${HACKATHON_REMINDER_HOURS} h until payment is complete.`
        : isFr
          ? `Rappel pour ${editionName} : votre place est toujours réservée (${reg.firstName} ${reg.lastName}). Payez pour confirmer et recevoir votre ticket QR. Nous vous rappelons toutes les ${HACKATHON_REMINDER_HOURS} h tant que le paiement n'est pas fait.`
          : `Reminder for ${editionName}: your seat is still reserved (${reg.firstName} ${reg.lastName}). Pay to confirm and receive your QR ticket. We remind you every ${HACKATHON_REMINDER_HOURS} h until payment is complete.`,
      cta: isFr ? "Payer maintenant" : "Pay now",
      footerHelp: isFr ? "Besoin d'aide ?" : "Need help?",
      footerContact: isFr ? "Contactez-nous" : "Contact us",
    },
    detailRows: [
      { label: isFr ? "Participant" : "Participant", value: `${reg.firstName} ${reg.lastName}` },
      { label: "Email", value: reg.email },
      {
        label: isFr ? "Lieu" : "Venue",
        value: formation ? nov26VenueLabel(isFr) : venueLabel(edition),
      },
      {
        label: isFr ? "Date" : "Date",
        value: formation ? nov26DateLabel(isFr) : dateLabel(isFr),
      },
      {
        label: isFr ? "Montant" : "Amount",
        value: `${reg.priceUsd} USD`,
      },
    ],
  });

  return sendEmail({ to: reg.email, subject, html, text });
}

export async function sendHackathonTicketEmail(args: {
  registrationId: string;
}): Promise<boolean> {
  const db = getDb();
  const [reg] = await db
    .select()
    .from(hackathonRegistrations)
    .where(eq(hackathonRegistrations.id, args.registrationId))
    .limit(1);
  if (!reg?.ticketCode || reg.paymentStatus !== "paid") return false;

  const [edition] = await db
    .select()
    .from(hackathonEditions)
    .where(eq(hackathonEditions.id, reg.editionId))
    .limit(1);

  const isFr = reg.locale !== "en";
  const ticketUrl = passPublicUrl(reg.ticketCode);
  const hubUrl = getAppAbsoluteUrl("/nov26/espace");
  const editionName = isFr
    ? (edition?.nameFr ?? "McBuleli Hackathon")
    : (edition?.nameEn ?? "McBuleli Hackathon");
  const formation = isNov26Edition(edition);
  const meetUrl = formation ? getNov26GoogleMeetUrl() : null;

  const subject = isFr
    ? formation
      ? `Inscription confirmée - ${editionName}`
      : `Votre ticket officiel - ${editionName}`
    : formation
      ? `Registration confirmed - ${editionName}`
      : `Your official ticket - ${editionName}`;

  const extraHtml = [
    renderHackathonTicketQrCardHtml({
      ticketUrl,
      ticketCode: reg.ticketCode,
      isFr,
      hint: formation
        ? isFr
          ? "Preuve d'inscription · sessions sur Google Meet (lien ci-dessous et dans votre espace)."
          : "Proof of registration · Google Meet sessions (link below and in your hub)."
        : undefined,
    }),
    formation && meetUrl
      ? renderNov26MeetAccessEmailHtml({
          meetUrl,
          recipientEmail: reg.email,
          isFr,
        })
      : formation
        ? renderNov26ParticipantAwarenessHtml(isFr)
        : "",
  ].join("");

  const securityFr = formation
    ? nov26FormationSecurityBlurb(true, reg.email)
    : `Sécurité : ce ticket est réservé au titulaire. Seul un compte McBuleli connecté avec l'email ${reg.email} peut l'ouvrir. Un lien partagé ne suffit pas.`;
  const securityEn = formation
    ? nov26FormationSecurityBlurb(false, reg.email)
    : `Security: this ticket is owner-only. Only a McBuleli account signed in as ${reg.email} can open it. A shared link is not enough.`;

  const { html, text } = renderMcBuleliEmail({
    locale: isFr ? "fr" : "en",
    illustration: "verify",
    actionUrl: formation ? hubUrl : ticketUrl,
    extraHtml,
    copy: {
      subject,
      preheader: formation
        ? isFr
          ? meetUrl
            ? `Paiement confirmé · Google Meet · ${nov26ScheduleLabel(true)}`
            : `Paiement confirmé · Espace formation · ${nov26ScheduleLabel(true)}`
          : meetUrl
            ? `Payment confirmed · Google Meet · ${nov26ScheduleLabel(false)}`
            : `Payment confirmed · Training hub · ${nov26ScheduleLabel(false)}`
        : isFr
          ? `Paiement confirmé · Ticket ${reg.ticketCode}. Accès exclusif à votre email McBuleli.`
          : `Payment confirmed · Ticket ${reg.ticketCode}. Exclusive access via your McBuleli email.`,
      title: isFr ? `Bienvenue ${reg.firstName}` : `Welcome ${reg.firstName}`,
      body: formation
        ? isFr
          ? meetUrl
            ? `Votre place à ${editionName} est confirmée (${nov26DateLabel(true)}, ${nov26ScheduleLabel(true)}). Utilisez le bouton Google Meet ci-dessous ou votre espace mcbuleli.com/nov26/espace (connexion avec ${reg.email}). Avant le 27 : ordinateur, Cursor avec Claude ou Codex, compte Google. Vous repartez avec votre projet, une démo et, si vous êtes présent, un certificat à votre nom. ${securityFr}`
            : `Votre place à ${editionName} est confirmée (${nov26DateLabel(true)}, ${nov26ScheduleLabel(true)}). Ouvrez votre espace pour le lien Google Meet et le support. Avant le 27 : ordinateur, Cursor avec Claude ou Codex, compte Google. Vous repartez avec votre projet, une démo et, si vous êtes présent, un certificat à votre nom. ${securityFr}`
          : meetUrl
            ? `Your seat for ${editionName} is confirmed (${nov26DateLabel(false)}, ${nov26ScheduleLabel(false)}). Use the Google Meet button below or your hub at mcbuleli.com/nov26/espace (sign in as ${reg.email}). Before the 27th: a computer, Cursor with Claude or Codex, and a Google account. You leave with your project, a demo, and a certificate in your name if you attend. ${securityEn}`
            : `Your seat for ${editionName} is confirmed (${nov26DateLabel(false)}, ${nov26ScheduleLabel(false)}). Open your hub for the Google Meet link and support. Before the 27th: a computer, Cursor with Claude or Codex, and a Google account. You leave with your project, a demo, and a certificate in your name if you attend. ${securityEn}`
        : isFr
          ? `Votre inscription à ${editionName} est confirmée. Conservez ce message et votre ticket QR (code ${reg.ticketCode}) - ils vous seront demandés à l'entrée du Silikin Village. ${securityFr}`
          : `Your registration for ${editionName} is confirmed. Keep this email and your QR ticket (code ${reg.ticketCode}) - you will need them at the Silikin Village entrance. ${securityEn}`,
      cta: formation
        ? isFr
          ? "Ouvrir mon espace formation"
          : "Open my training hub"
        : isFr
          ? "Ouvrir mon ticket"
          : "Open my ticket",
      footerHelp: isFr ? "Besoin d'aide ?" : "Need help?",
      footerContact: isFr ? "Contactez-nous" : "Contact us",
    },
    detailRows: [
      { label: isFr ? "Participant" : "Participant", value: `${reg.firstName} ${reg.lastName}` },
      { label: "Email", value: reg.email },
      { label: isFr ? "Téléphone" : "Phone", value: reg.phone },
      { label: isFr ? "Édition" : "Edition", value: editionName },
      {
        label: isFr ? "Lieu" : "Venue",
        value: formation ? nov26VenueLabel(isFr) : venueLabel(edition),
      },
      {
        label: isFr ? "Date" : "Date",
        value: formation ? nov26DateLabel(isFr) : dateLabel(isFr),
      },
      {
        label: isFr ? "Pack" : "Pack",
        value: formation ? nov26PackLabel(isFr) : hackathonPackLabel(isFr, 100),
      },
      { label: isFr ? "Code ticket" : "Ticket code", value: reg.ticketCode },
      ...(formation && meetUrl
        ? [{ label: "Google Meet", value: meetUrl }]
        : []),
      {
        label: isFr ? "Accès ticket" : "Ticket access",
        value: isFr
          ? `Exclusif · compte McBuleli = ${reg.email}`
          : `Exclusive · McBuleli account = ${reg.email}`,
      },
      { label: isFr ? "Réf. inscription" : "Registration ID", value: reg.id.slice(0, 8).toUpperCase() },
    ],
  });

  return sendEmail({ to: reg.email, subject, html, text });
}

/** Contributions / role card for confirmed partners. */
export function renderHackathonPartnerRoleCardHtml(args: {
  roleLabel: string;
  contributions: string[];
  isFr: boolean;
}): string {
  const { roleLabel, contributions, isFr } = args;
  const rows = contributions
    .map(
      (item, i) => `<tr>
      <td style="padding:10px 12px;${i < contributions.length - 1 ? `border-bottom:1px solid ${EMAIL_BRAND.border};` : ""}font-size:14px;line-height:1.45;color:${EMAIL_BRAND.text};">
        <span style="display:inline-block;width:22px;height:22px;line-height:22px;text-align:center;border-radius:8px;background:${EMAIL_BRAND.mint};color:${EMAIL_BRAND.primary};font-size:11px;font-weight:800;margin-right:8px;">${i + 1}</span>${item}
      </td>
    </tr>`,
    )
    .join("");

  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${EMAIL_BRAND.white};border:1px solid ${EMAIL_BRAND.border};border-radius:16px;overflow:hidden;">
  <tr>
    <td style="padding:14px 18px 8px;background:${EMAIL_BRAND.mint};border-bottom:1px solid ${EMAIL_BRAND.border};text-align:center;">
      <p style="margin:0;font-size:11px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;color:${EMAIL_BRAND.primary};">${isFr ? "Rôle partenaire" : "Partner role"}</p>
    </td>
  </tr>
  <tr>
    <td style="padding:18px 18px 8px;text-align:center;background:${EMAIL_BRAND.white};">
      <p style="margin:0;display:inline-block;background:${EMAIL_BRAND.mint};border:1px solid ${EMAIL_BRAND.border};border-radius:999px;padding:8px 16px;font-size:14px;font-weight:800;color:${EMAIL_BRAND.primary};">${roleLabel}</p>
    </td>
  </tr>
  <tr>
    <td style="padding:8px 14px 6px;background:${EMAIL_BRAND.white};">
      <p style="margin:0 0 6px;padding:0 4px;font-size:11px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:${EMAIL_BRAND.muted};">${isFr ? "Contributions confirmées" : "Confirmed contributions"}</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid ${EMAIL_BRAND.border};border-radius:12px;overflow:hidden;">
        ${rows}
      </table>
    </td>
  </tr>
  <tr>
    <td style="padding:0 18px 16px;background:${EMAIL_BRAND.white};font-size:0;line-height:0;">&nbsp;</td>
  </tr>
</table>`;
}

export type HackathonPartnerConfirmArgs = {
  to: string;
  orgName: string;
  contactName: string;
  roleLabel: string;
  contributions: string[];
  referentEmail?: string;
  /** Partner door badge code (MBP-…) */
  ticketCode?: string;
  locale?: "fr" | "en";
  /** Prefix subject for tests, e.g. [TEST] */
  subjectPrefix?: string;
};

/** Official partnership confirmation email (polished cards + QR badge). */
export function buildHackathonPartnerConfirmEmail(
  args: HackathonPartnerConfirmArgs,
): { subject: string; html: string; text: string } {
  const isFr = args.locale !== "en";
  const editionName = "McBuleli Hackathon";
  const subjectBase = isFr
    ? `Partenariat confirmé - ${args.orgName} × ${editionName}`
    : `Partnership confirmed - ${args.orgName} × ${editionName}`;
  const subject = `${args.subjectPrefix ?? ""}${subjectBase}`;

  const roleCard = renderHackathonPartnerRoleCardHtml({
    roleLabel: args.roleLabel,
    contributions: args.contributions,
    isFr,
  });

  const passUrl = args.ticketCode
    ? passPublicUrl(args.ticketCode)
    : "https://mcbuleli.org/hackathon";

  const qrCard = args.ticketCode
    ? `<div style="height:12px;font-size:0;line-height:0;">&nbsp;</div>${renderHackathonTicketQrCardHtml({
        ticketUrl: passUrl,
        ticketCode: args.ticketCode,
        isFr,
        heading: isFr ? "Badge QR partenaire" : "Partner QR badge",
        hint: isFr
          ? "Présentez ce QR à l'entrée. Valable toute la journée du hackathon."
          : "Show this QR at the entrance. Valid for both hackathon days.",
      })}`
    : "";

  const extraHtml = `${roleCard}${qrCard}`;

  const { html, text } = renderMcBuleliEmail({
    locale: isFr ? "fr" : "en",
    illustration: "verify",
    actionUrl: passUrl,
    extraHtml,
    copy: {
      subject,
      preheader: isFr
        ? `Bienvenue partenaire · ${args.roleLabel}${args.ticketCode ? ` · Badge ${args.ticketCode}` : ""}.`
        : `Welcome partner · ${args.roleLabel}${args.ticketCode ? ` · Badge ${args.ticketCode}` : ""}.`,
      title: isFr
        ? `Bienvenue ${args.contactName}`
        : `Welcome ${args.contactName}`,
      body: isFr
        ? `Nous confirmons officiellement le partenariat de ${args.orgName} pour le ${editionName}. Conservez votre badge QR pour l'accès à la porte (valable toute la journée). Sécurité : seul le compte McBuleli lié à l'email du titulaire du badge peut l'ouvrir.`
        : `We officially confirm ${args.orgName}'s partnership for the ${editionName}. Keep your QR badge for door access (valid both days). Security: only the McBuleli account matching the badge holder email can open it.`,
      cta: args.ticketCode
        ? isFr
          ? "Ouvrir mon badge"
          : "Open my badge"
        : isFr
          ? "Voir le programme"
          : "View the program",
      footerHelp: isFr ? "Besoin d'aide ?" : "Need help?",
      footerContact: isFr ? "Contactez-nous" : "Contact us",
    },
    detailRows: [
      { label: isFr ? "Organisation" : "Organization", value: args.orgName },
      { label: isFr ? "Référent" : "Contact", value: args.contactName },
      ...(args.referentEmail
        ? [{ label: "Email", value: args.referentEmail }]
        : []),
      { label: isFr ? "Rôle" : "Role", value: args.roleLabel },
      ...(args.ticketCode
        ? [
            {
              label: isFr ? "Code badge" : "Badge code",
              value: args.ticketCode,
            },
            {
              label: isFr ? "Accès badge" : "Badge access",
              value: isFr
                ? `Exclusif · compte McBuleli = email du titulaire`
                : `Exclusive · McBuleli account = holder email`,
            },
          ]
        : []),
      { label: isFr ? "Édition" : "Edition", value: editionName },
      {
        label: isFr ? "Lieu" : "Venue",
        value: `${HACKATHON_VENUE_SILIKIN}, Kinshasa`,
      },
      { label: isFr ? "Date" : "Date", value: dateLabel(isFr) },
      {
        label: isFr ? "Statut" : "Status",
        value: isFr ? "Partenariat confirmé" : "Partnership confirmed",
      },
    ],
  });

  return { subject, html, text };
}

export async function sendHackathonPartnerConfirmEmail(
  args: HackathonPartnerConfirmArgs,
): Promise<boolean> {
  const { subject, html, text } = buildHackathonPartnerConfirmEmail(args);
  return sendEmail({ to: args.to, subject, html, text });
}

export async function sendHackathonPartnerAckEmail(args: {
  to: string;
  orgName: string;
  contactName: string;
  locale: "fr" | "en";
}): Promise<boolean> {
  const isFr = args.locale !== "en";
  const subject = isFr
    ? "Partenariat McBuleli Hackathon - demande reçue"
    : "McBuleli Hackathon partnership - request received";
  const { html, text } = renderMcBuleliEmail({
    locale: isFr ? "fr" : "en",
    illustration: "verify",
    actionUrl: "https://mcbuleli.org/hackathon#partner",
    copy: {
      subject,
      preheader: isFr
        ? "Merci. Notre équipe vous recontacte bientôt."
        : "Thanks. Our team will follow up soon.",
      title: isFr
        ? `Bonjour ${args.contactName}`
        : `Hi ${args.contactName}`,
      body: isFr
        ? `Nous avons bien reçu la demande de partenariat de ${args.orgName} pour le Hackathon McBuleli. Notre équipe revient vers vous sous peu.`
        : `We received the partnership request from ${args.orgName} for the McBuleli Hackathon. Our team will get back to you shortly.`,
      cta: isFr ? "Voir le programme" : "View the program",
      footerHelp: isFr ? "Besoin d'aide ?" : "Need help?",
      footerContact: isFr ? "Contactez-nous" : "Contact us",
    },
  });

  return sendEmail({ to: args.to, subject, html, text });
}

export async function sendHackathonSponsorAckEmail(args: {
  to: string;
  companyName: string;
  contactName: string;
  pack: string;
  locale: "fr" | "en";
}): Promise<boolean> {
  const isFr = args.locale !== "en";
  const subject = isFr
    ? "Sponsorship McBuleli Hackathon - demande reçue"
    : "McBuleli Hackathon sponsorship - request received";
  const { html, text } = renderMcBuleliEmail({
    locale: isFr ? "fr" : "en",
    illustration: "verify",
    actionUrl: "https://mcbuleli.org/hackathon#sponsor",
    copy: {
      subject,
      preheader: isFr
        ? "Merci pour votre intérêt."
        : "Thanks for your interest.",
      title: isFr
        ? `Bonjour ${args.contactName}`
        : `Hi ${args.contactName}`,
      body: isFr
        ? `Nous avons reçu la demande de sponsorship de ${args.companyName} (pack ${args.pack}). Nous revenons vers vous avec la grille et les prochaines étapes.`
        : `We received the sponsorship request from ${args.companyName} (pack ${args.pack}). We will follow up with the package details and next steps.`,
      cta: isFr ? "Voir le Hackathon" : "View the Hackathon",
      footerHelp: isFr ? "Besoin d'aide ?" : "Need help?",
      footerContact: isFr ? "Contactez-nous" : "Contact us",
    },
  });

  return sendEmail({ to: args.to, subject, html, text });
}

/** @deprecated Legacy 24h confirm links. */
export async function sendKinshasaConfirmEmail(args: {
  to: string;
  firstName: string;
  confirmUrl: string;
  scorePercent: number;
  holdExpiresAt: string | null;
  locale?: "fr" | "en";
}): Promise<boolean> {
  const isFr = args.locale !== "en";
  const subject = isFr
    ? "Confirmez votre place gratuite - promo Kinshasa"
    : "Confirm your free seat - Kinshasa promo";
  const { html, text } = renderMcBuleliEmail({
    locale: isFr ? "fr" : "en",
    illustration: "verify",
    actionUrl: args.confirmUrl,
    copy: {
      subject,
      preheader: isFr
        ? `Quiz réussi (${args.scorePercent} %). Confirmez pour recevoir votre ticket.`
        : `Quiz passed (${args.scorePercent}%). Confirm to receive your ticket.`,
      title: isFr ? `Bravo ${args.firstName}` : `Well done ${args.firstName}`,
      body: isFr
        ? `Vous avez réussi le quiz promo Kinshasa (${args.scorePercent} %). Confirmez votre place pour recevoir le ticket QR.`
        : `You passed the Kinshasa promo quiz (${args.scorePercent}%). Confirm your seat to receive the QR ticket.`,
      cta: isFr ? "Confirmer ma place" : "Confirm my seat",
      footerHelp: isFr ? "Besoin d'aide ?" : "Need help?",
      footerContact: isFr ? "Contactez-nous" : "Contact us",
    },
    detailRows: [
      { label: isFr ? "Score" : "Score", value: `${args.scorePercent} %` },
      { label: isFr ? "Promo" : "Promo", value: "KINSHASA" },
    ],
  });
  return sendEmail({ to: args.to, subject, html, text });
}

/** Quiz Kinshasa - échec (une seule tentative). */
export async function sendKinshasaFailEmail(args: {
  to: string;
  firstName: string;
  scorePercent: number;
  correct: number;
  total: number;
  locale?: "fr" | "en";
}): Promise<boolean> {
  const isFr = args.locale !== "en";
  const subject = isFr
    ? "Résultat quiz Kinshasa - score insuffisant"
    : "Kinshasa quiz result - score too low";
  const { html, text } = renderMcBuleliEmail({
    locale: isFr ? "fr" : "en",
    illustration: "verify",
    actionUrl: "https://mcbuleli.org/hackathon",
    copy: {
      subject,
      preheader: isFr
        ? `Score ${args.scorePercent} % - place gratuite non débloquée.`
        : `Score ${args.scorePercent}% - free seat not unlocked.`,
      title: isFr ? `Bonjour ${args.firstName}` : `Hi ${args.firstName}`,
      body: isFr
        ? `Merci d'avoir passé le quiz informatique promo Kinshasa. Votre score est de ${args.correct}/${args.total} (${args.scorePercent} %). Il faut au moins 70 % (7/10) pour une place gratuite. Cette tentative est close : le même e-mail ou téléphone ne peut pas repasser le quiz. Vous pouvez toujours vous inscrire au tarif normal sur le site du hackathon.`
        : `Thanks for taking the Kinshasa promo IT quiz. Your score is ${args.correct}/${args.total} (${args.scorePercent}%). You need at least 70% (7/10) for a free seat. This attempt is closed: the same email or phone cannot retake the quiz. You can still register at the standard price on the hackathon site.`,
      cta: isFr ? "Voir le hackathon" : "View the hackathon",
      footerHelp: isFr ? "Besoin d'aide ?" : "Need help?",
      footerContact: isFr ? "Contactez-nous" : "Contact us",
    },
    detailRows: [
      {
        label: isFr ? "Score" : "Score",
        value: `${args.correct}/${args.total} · ${args.scorePercent} %`,
      },
      {
        label: isFr ? "Seuil" : "Pass mark",
        value: isFr ? "70 % (7/10)" : "70% (7/10)",
      },
      {
        label: isFr ? "Statut" : "Status",
        value: isFr ? "Tentative close" : "Attempt closed",
      },
    ],
  });
  return sendEmail({ to: args.to, subject, html, text });
}

function renderPracticalListHtml(title: string, items: string[]): string {
  const rows = items
    .map(
      (item, i) => `<tr>
      <td style="padding:8px 12px;${i < items.length - 1 ? `border-bottom:1px solid ${EMAIL_BRAND.border};` : ""}font-size:14px;line-height:1.45;color:${EMAIL_BRAND.text};">
        <span style="display:inline-block;width:22px;height:22px;line-height:22px;text-align:center;border-radius:8px;background:${EMAIL_BRAND.mint};color:${EMAIL_BRAND.primary};font-size:11px;font-weight:800;margin-right:8px;">${i + 1}</span>${item}
      </td>
    </tr>`,
    )
    .join("");
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${EMAIL_BRAND.white};border:1px solid ${EMAIL_BRAND.border};border-radius:16px;overflow:hidden;margin-top:12px;">
  <tr>
    <td style="padding:14px 18px 8px;background:${EMAIL_BRAND.mint};border-bottom:1px solid ${EMAIL_BRAND.border};">
      <p style="margin:0;font-size:11px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;color:${EMAIL_BRAND.primary};">${title}</p>
    </td>
  </tr>
  <tr>
    <td style="padding:8px 10px 14px;background:${EMAIL_BRAND.white};">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid ${EMAIL_BRAND.border};border-radius:12px;overflow:hidden;">
        ${rows}
      </table>
    </td>
  </tr>
</table>`;
}

/** After Kinshasa confirm: ticket + orientation (à apporter / déroulé). */
export async function sendKinshasaTicketAndOrientationEmail(args: {
  registrationId: string;
}): Promise<boolean> {
  const db = getDb();
  const [reg] = await db
    .select()
    .from(hackathonRegistrations)
    .where(eq(hackathonRegistrations.id, args.registrationId))
    .limit(1);
  if (!reg?.ticketCode || reg.paymentStatus !== "paid") return false;

  const [edition] = await db
    .select()
    .from(hackathonEditions)
    .where(eq(hackathonEditions.id, reg.editionId))
    .limit(1);

  const isFr = reg.locale !== "en";
  const ticketUrl = passPublicUrl(reg.ticketCode);
  const editionName = isFr
    ? (edition?.nameFr ?? "McBuleli Hackathon")
    : (edition?.nameEn ?? "McBuleli Hackathon");

  const { HACKATHON_PRACTICAL_SECTIONS } = await import(
    "@/lib/hackathon/practical-info"
  );
  const bring = HACKATHON_PRACTICAL_SECTIONS.find((s) => s.id === "bring");
  const dayFlow = HACKATHON_PRACTICAL_SECTIONS.find((s) => s.id === "day-flow");
  const whenWhere = HACKATHON_PRACTICAL_SECTIONS.find(
    (s) => s.id === "when-where",
  );

  const orientationHtml = [
    whenWhere
      ? renderPracticalListHtml(
          isFr ? whenWhere.titleFr : whenWhere.titleEn,
          isFr ? whenWhere.itemsFr : whenWhere.itemsEn,
        )
      : "",
    bring
      ? renderPracticalListHtml(
          isFr ? bring.titleFr : bring.titleEn,
          isFr ? bring.itemsFr : bring.itemsEn,
        )
      : "",
    dayFlow
      ? renderPracticalListHtml(
          isFr ? dayFlow.titleFr : dayFlow.titleEn,
          isFr ? dayFlow.itemsFr : dayFlow.itemsEn,
        )
      : "",
  ].join("");

  const qrCard = renderHackathonTicketQrCardHtml({
    ticketUrl,
    ticketCode: reg.ticketCode,
    isFr,
  });

  const subject = isFr
    ? `Votre ticket gratuit - promo Kinshasa · ${editionName}`
    : `Your free ticket - Kinshasa promo · ${editionName}`;

  const securityFr = `Sécurité : seul le compte McBuleli connecté avec ${reg.email} peut ouvrir ce ticket.`;
  const securityEn = `Security: only the McBuleli account signed in as ${reg.email} can open this ticket.`;

  const { html, text } = renderMcBuleliEmail({
    locale: isFr ? "fr" : "en",
    illustration: "verify",
    actionUrl: ticketUrl,
    extraHtml: `${qrCard}${orientationHtml}`,
    copy: {
      subject,
      preheader: isFr
        ? `Quiz réussi · Ticket ${reg.ticketCode} · Silikin Village`
        : `Quiz passed · Ticket ${reg.ticketCode} · Silikin Village`,
      title: isFr ? `Bienvenue ${reg.firstName}` : `Welcome ${reg.firstName}`,
      body: isFr
        ? `Bravo : vous avez réussi le quiz informatique promo Kinshasa. Votre place gratuite pour ${editionName} est confirmée. Conservez ce ticket QR pour l'entrée. Préparez laptop, chargeur, Cursor et compte GitHub (détails ci-dessous). ${securityFr}`
        : `Well done: you passed the Kinshasa promo IT quiz. Your free seat for ${editionName} is confirmed. Keep this QR ticket for entry. Bring laptop, charger, Cursor and a GitHub account (details below). ${securityEn}`,
      cta: isFr ? "Ouvrir mon ticket" : "Open my ticket",
      footerHelp: isFr ? "Besoin d'aide ?" : "Need help?",
      footerContact: isFr ? "Contactez-nous" : "Contact us",
    },
    detailRows: [
      {
        label: isFr ? "Participant" : "Participant",
        value: `${reg.firstName} ${reg.lastName}`,
      },
      { label: "Email", value: reg.email },
      { label: isFr ? "Téléphone" : "Phone", value: reg.phone },
      { label: isFr ? "Lieu" : "Venue", value: venueLabel(edition) },
      { label: isFr ? "Date" : "Date", value: dateLabel(isFr) },
      { label: isFr ? "Code ticket" : "Ticket code", value: reg.ticketCode },
      {
        label: isFr ? "Accès" : "Access",
        value: isFr
          ? `Exclusif · compte = ${reg.email}`
          : `Exclusive · account = ${reg.email}`,
      },
      {
        label: isFr ? "Promo" : "Promo",
        value: isFr ? "KINSHASA · gratuit" : "KINSHASA · free",
      },
    ],
  });

  return sendEmail({ to: reg.email, subject, html, text });
}
