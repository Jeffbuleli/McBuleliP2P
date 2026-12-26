import Link from "next/link";
import type { Messages } from "@/i18n/messages";
import { McbPiCopyValue } from "@/components/help/mcb-pi-copy-value";
import {
  PI_MCB_ASSET_CODE,
  PI_MCB_PI_TOML_URL,
  PI_MCB_TESTNET_ISSUER_G,
} from "@/lib/pi-mcb-public";

function Block({
  title,
  body,
  bullets,
}: {
  title: string;
  body?: string;
  bullets?: string[];
}) {
  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
      <h2 className="text-sm font-bold uppercase tracking-wide text-[#305F33]">{title}</h2>
      {body ? (
        <p className="mt-2 text-sm leading-relaxed text-stone-700">{body}</p>
      ) : null}
      {bullets && bullets.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {bullets.map((b) => (
            <li
              key={b}
              className="flex gap-2 text-sm leading-relaxed text-stone-700"
            >
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#305F33]" />
              <span>{b}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export function McbPiHelpArticle({ d }: { d: Messages }) {
  return (
    <div className="space-y-4">
      <Block
        title={d.mcb_pi_help_s1_title}
        body={d.mcb_pi_help_s1_body}
        bullets={[d.mcb_pi_help_s1_b1, d.mcb_pi_help_s1_b2, d.mcb_pi_help_s1_b3]}
      />

      <section className="rounded-2xl border border-amber-200 bg-amber-50/90 p-4">
        <h2 className="text-sm font-bold text-amber-950">{d.mcb_pi_help_token_box_title}</h2>
        <dl className="mt-2 space-y-1.5 font-mono text-[11px] text-amber-900">
          <div>
            <dt className="inline font-sans font-semibold">{d.mcb_pi_help_token_network}: </dt>
            <dd className="inline">Pi Testnet</dd>
          </div>
          <div>
            <dt className="inline font-sans font-semibold">{d.mcb_pi_help_token_code}: </dt>
            <dd className="inline">{PI_MCB_ASSET_CODE}</dd>
          </div>
          <div>
            <dt className="font-sans font-semibold">{d.mcb_pi_help_token_issuer}</dt>
            <dd className="mt-1">
              <McbPiCopyValue
                value={PI_MCB_TESTNET_ISSUER_G}
                copyLabel={d.mcb_pi_help_copy}
                copiedLabel={d.mcb_pi_help_copied}
              />
            </dd>
          </div>
        </dl>
        <p className="mt-3 text-[11px] leading-relaxed text-amber-900/90">
          {d.mcb_pi_help_token_toml}{" "}
          <a
            href={PI_MCB_PI_TOML_URL}
            className="font-semibold underline"
            target="_blank"
            rel="noopener noreferrer"
          >
            pi.toml
          </a>
        </p>
      </section>

      <Block
        title={d.mcb_pi_help_s2_title}
        body={d.mcb_pi_help_s2_body}
        bullets={[
          d.mcb_pi_help_s2_b1,
          d.mcb_pi_help_s2_b2,
          d.mcb_pi_help_s2_b3,
          d.mcb_pi_help_s2_b4,
        ]}
      />

      <Block
        title={d.mcb_pi_help_s3_title}
        body={d.mcb_pi_help_s3_body}
        bullets={[
          d.mcb_pi_help_s3_b1,
          d.mcb_pi_help_s3_b2,
          d.mcb_pi_help_s3_b3,
          d.mcb_pi_help_s3_b4,
          d.mcb_pi_help_s3_b5,
        ]}
      />

      <Block
        title={d.mcb_pi_help_s4_title}
        body={d.mcb_pi_help_s4_body}
        bullets={[d.mcb_pi_help_s4_b1, d.mcb_pi_help_s4_b2]}
      />

      <Block
        title={d.mcb_pi_help_s5_title}
        body={d.mcb_pi_help_s5_body}
        bullets={[d.mcb_pi_help_s5_b1, d.mcb_pi_help_s5_b2, d.mcb_pi_help_s5_b3]}
      />

      <Block
        title={d.mcb_pi_help_faq_title}
        bullets={[
          d.mcb_pi_help_faq_b1,
          d.mcb_pi_help_faq_b2,
          d.mcb_pi_help_faq_b3,
          d.mcb_pi_help_faq_b4,
        ]}
      />

      <div className="flex flex-col gap-2 sm:flex-row">
        <Link
          href="/app/wallet/points"
          className="inline-flex min-h-[44px] items-center justify-center rounded-2xl bg-[#305F33] px-5 text-sm font-bold text-white"
        >
          {d.mcb_pi_help_cta_points}
        </Link>
        <Link
          href="/login?next=%2Fapp%2Fwallet%2Fpoints"
          className="inline-flex min-h-[44px] items-center justify-center rounded-2xl border border-stone-300 px-5 text-sm font-bold text-[#305F33]"
        >
          {d.mcb_pi_help_cta_login}
        </Link>
      </div>
    </div>
  );
}