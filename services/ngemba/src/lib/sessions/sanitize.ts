/** Revue du 6 novembre 2026. */
import { actorHasScope } from "@/lib/access/bridge";
import type { OpsActor } from "@/lib/access/types";
import type { AlertSessionRecord } from "@/lib/sessions/store";

/** Vue citoyenne : jamais IP / UA / token / proches / routing interne. */
export function sanitizeCitizenSession(session: AlertSessionRecord) {
  const {
    trustedContacts: _tc,
    reporter: _reporter,
    routingMeta: _rm,
    citizenToken: _tok,
    clientIp: _ip,
    userAgent: _ua,
    ...rest
  } = session;
  const phase = session.routingMeta?.accompanimentPhase;
  const channel = session.routingMeta?.primaryChannel ?? session.source;
  return {
    ...rest,
    trustedContacts: [] as AlertSessionRecord["trustedContacts"],
    reporter: null,
    routingMeta: null,
    citizenToken: null,
    clientIp: null,
    userAgent: null,
    locationSource: session.locationSource,
    citizenTracking: {
      phase:
        phase ??
        (session.status === "closed" || session.status === "cancelled"
          ? "closed"
          : session.status === "oriented" || session.status === "active"
            ? "active"
            : "received"),
      channel,
      lastEventAt:
        session.statusHistory?.[session.statusHistory.length - 1]?.at ??
        session.createdAt,
    },
  };
}

/** Vue OPS : IP/UA visibles pour investigation, token anonymise (pas expose). */
export function sanitizeOpsSession(session: AlertSessionRecord) {
  const { citizenToken: _tok, ...rest } = session;
  return {
    ...rest,
    citizenToken: null,
  };
}

/**
 * Phase 3 - redaction selon scopes ABAC.
 * Sans scope pii : pas IP/UA/proches.
 * Sans scope evidence : medias vides (liste).
 */
export function sanitizeOpsSessionForActor(
  session: AlertSessionRecord,
  actor: OpsActor,
) {
  const base = sanitizeOpsSession(session);
  const hasPii = actorHasScope(actor, "pii");
  const hasEvidence = actorHasScope(actor, "evidence");

  return {
    ...base,
    clientIp: hasPii ? base.clientIp : null,
    userAgent: hasPii ? base.userAgent : null,
    trustedContacts: hasPii ? base.trustedContacts : [],
    reporter: hasPii ? base.reporter : null,
    media: hasEvidence ? base.media : [],
    access: {
      scopes: actor.accreditation.scopes,
      level: actor.accreditation.level,
      organizationId: actor.organizationId,
      accreditationStatus: actor.accreditation.status,
    },
  };
}

export type RelatedAlertSummary = {
  id: string;
  status: AlertSessionRecord["status"];
  urgency: AlertSessionRecord["urgency"];
  createdAt: string;
  source: AlertSessionRecord["source"];
};
