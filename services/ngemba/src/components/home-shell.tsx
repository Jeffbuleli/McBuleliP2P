"use client";

import type { ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  IconBook,
  IconEye,
  IconHeart,
  IconShield,
} from "@/components/icons";
import { DiscreteCornerPads } from "@/components/discrete-corner-pads";
import { PwaInstallReminder } from "@/components/pwa-install";
import { useCitizenLocale } from "@/hooks/use-citizen-locale";
import { messages } from "@/lib/i18n";
import {
  EXTREME_KINDS,
  readCitizenProfile,
  type ExtremeKind,
} from "@/lib/citizen/profile";
import { fireDiscretePanicAlert } from "@/lib/discrete/fire-alert";
import { useLongPress } from "@/lib/discrete/long-press";
import { useTripleTap } from "@/lib/discrete/triple-tap";
import { vibrateDiscreteAlert } from "@/lib/discrete/vibrate";
import {
  citizenPagePad,
  citizenShellMaxWidth,
  sosButtonSize,
  sosIconSize,
  sosLabelClass,
  useDeviceClass,
  type DeviceClass,
} from "@/lib/ui/device";

function IconLink({
  icon,
  label,
  href,
  device,
}: {
  icon: ReactNode;
  label: string;
  href: string;
  device: DeviceClass;
}) {
  const box =
    device === "desktop"
      ? "size-12"
      : device === "tablet"
        ? "size-11"
        : "size-10";
  const text =
    device === "desktop"
      ? "text-xs"
      : "text-[11px]";
  return (
    <Link
      href={href}
      className="flex min-w-[4.5rem] flex-1 flex-col items-center gap-1.5 rounded-xl px-2 py-2 text-ng-primary transition hover:bg-ng-primary-muted/60"
    >
      <span
        className={`inline-flex ${box} items-center justify-center rounded-xl bg-ng-primary-muted text-ng-primary`}
      >
        {icon}
      </span>
      <span className={`${text} font-semibold tracking-tight`}>{label}</span>
    </Link>
  );
}

export function HomeShell({ initialLocale }: { initialLocale?: string }) {
  const router = useRouter();
  const { locale, href } = useCitizenLocale(initialLocale);
  const t = messages[locale];
  const device = useDeviceClass();
  const firing = useRef(false);
  const [discreteBusy, setDiscreteBusy] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [extremeOpen, setExtremeOpen] = useState(false);

  useEffect(() => {
    setFirstName(readCitizenProfile().firstName.trim());
  }, []);

  const openDiscrete = useCallback((kind?: ExtremeKind) => {
    if (firing.current) return;
    firing.current = true;
    setDiscreteBusy(true);
    setExtremeOpen(false);
    vibrateDiscreteAlert();
    void fireDiscretePanicAlert({ locale, extremeKind: kind }).then((result) => {
      firing.current = false;
      setDiscreteBusy(false);
      if (!result.ok) return;
      const dest = `${href(`/session/${result.id}`)}&discrete=1`;
      router.push(dest);
      window.setTimeout(() => {
        if (!window.location.pathname.includes(`/session/${result.id}`)) {
          window.location.assign(dest);
        }
      }, 900);
    });
  }, [href, locale, router]);

  const onLogoTap = useTripleTap(() => openDiscrete());
  const longPress = useLongPress(() => setExtremeOpen(true), 900);

  return (
    <main
      className={`ng-shell relative mx-auto flex min-h-dvh flex-col ${citizenPagePad(device)} ${citizenShellMaxWidth(device)}`}
    >
      <DiscreteCornerPads onTrigger={openDiscrete} />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-[radial-gradient(ellipse_at_top,_rgba(136,35,100,0.08),_transparent_60%)]"
        aria-hidden
      />

      <header className="relative z-10 flex shrink-0 items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={discreteBusy}
            onClick={() => {
              if (longPress.consumeSuppressClick()) return;
              onLogoTap();
            }}
            onPointerDown={longPress.onPointerDown}
            onPointerUp={longPress.onPointerUp}
            onPointerCancel={longPress.onPointerCancel}
            onPointerLeave={longPress.onPointerLeave}
            onContextMenu={(e) => e.preventDefault()}
            className="inline-flex touch-manipulation items-center justify-center overflow-hidden rounded-full bg-white shadow-[0_8px_22px_-12px_rgba(11,16,32,0.45)] ring-1 ring-[rgba(15,35,70,0.18)] select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-ng-primary disabled:opacity-70"
            style={{
              width: device === "desktop" ? 56 : device === "tablet" ? 52 : 48,
              height: device === "desktop" ? 56 : device === "tablet" ? 52 : 48,
            }}
            aria-label="Ngemba"
          >
            <img
              src="/brand/ngemba-logo.png"
              alt="Ngemba RDC"
              width={40}
              height={40}
              className="pointer-events-none size-[70%] object-contain"
              draggable={false}
            />
          </button>
          <div>
            <p
              className={`font-semibold tracking-[0.2em] text-ng-primary uppercase ${
                device === "desktop" ? "text-xs" : "text-[11px]"
              }`}
            >
              Ngemba RDC
            </p>
            <p
              className={`mt-0.5 font-medium text-ng-muted ${
                device === "desktop" ? "text-base" : "text-sm"
              }`}
            >
              {t.tagline}
            </p>
          </div>
        </div>
        <Link
          href={href("/compte")}
          className="inline-flex min-h-9 max-w-[9rem] items-center rounded-full border border-[var(--ng-border)] bg-ng-surface px-3 text-xs font-semibold text-ng-primary"
        >
          <span className="truncate">{firstName || "Compte"}</span>
        </Link>
      </header>

      {/* SOS hero - centered in remaining upper space */}
      <section className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center py-6">
        <Link
          href={href("/sos")}
          aria-label={`${t.sos} - ${t.sosHint}`}
          className={`ng-sos-pulse relative mx-auto flex ${sosButtonSize(device)} flex-col items-center justify-center rounded-full bg-ng-urgent text-white`}
        >
          <IconShield className={`mb-1.5 ${sosIconSize(device)} text-white/90`} />
          <span
            className={`${sosLabelClass(device)} font-bold leading-none tracking-wide`}
          >
            {t.sos}
          </span>
          <span
            className={`mt-1.5 font-medium opacity-90 ${
              device === "desktop" ? "text-xs" : "text-[10px]"
            }`}
          >
            {t.sosHint}
          </span>
        </Link>
      </section>

      {/* Secondary actions - pushed toward bottom; SOS keeps vertical center */}
      <section className="relative z-10 mt-auto flex w-full flex-col items-center gap-6 pt-4 pb-1">
        <nav
          className={`flex w-full items-start justify-center gap-1 ${
            device === "desktop"
              ? "max-w-lg gap-3"
              : device === "tablet"
                ? "max-w-md gap-2"
                : "max-w-md"
          }`}
          aria-label="Actions"
        >
          <IconLink
            icon={<IconEye className="size-5" />}
            label={t.witness}
            href={href("/witness")}
            device={device}
          />
          <IconLink
            icon={<IconHeart className="size-5" />}
            label={t.school}
            href={href("/vbg")}
            device={device}
          />
          <IconLink
            icon={<IconBook className="size-5" />}
            label={t.youth}
            href={href("/enquete")}
            device={device}
          />
        </nav>
      </section>

      {extremeOpen ? (
        <div className="fixed inset-x-0 bottom-0 z-50 border-t border-[var(--ng-border)] bg-ng-surface p-4 shadow-lg">
          <p className="text-sm font-semibold text-ng-text">Type de danger extrême</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {EXTREME_KINDS.map((kind) => (
              <button
                key={kind.id}
                type="button"
                disabled={discreteBusy}
                onClick={() => openDiscrete(kind.id)}
                className="min-h-11 rounded-xl bg-ng-urgent px-3 text-sm font-semibold text-white disabled:opacity-50"
              >
                {kind.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setExtremeOpen(false)}
            className="mt-3 text-xs font-semibold text-ng-muted"
          >
            Fermer
          </button>
        </div>
      ) : null}

      <PwaInstallReminder
        title={t.installApp}
        reminder={t.installReminder}
        installLabel={t.installApp}
        laterLabel={t.installLater}
        iosHint={t.installIos}
      />
    </main>
  );
}
