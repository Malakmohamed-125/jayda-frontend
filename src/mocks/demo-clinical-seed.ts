import type { Schemas } from '@/lib/api/schema';
import { robsonGroup } from '@/lib/clinical/robson';
import { addDays } from '@/lib/dates/format';
import type { ClinicalDb } from './clinical-db';
import { cairoLocalToUtcIso, mockClock } from './clock';
import { clinicalReference, formTemplates } from './fixtures/clinical-reference';
import {
  PROTO_CASES,
  PROTO_DELIVERIES,
  PROTO_DIAGNOSTIC_ORDERS,
  PROTO_FORMS,
  PROTO_HISTORIES,
  PROTO_MED_ORDERS,
  PROTO_NOTES,
  PROTO_PACU,
  PROTO_SIGNATURE_IMAGE,
  PROTO_VITALS,
  type ProtoTime,
} from './fixtures/demo-clinical';

type S = Schemas;

/**
 * Loads the prototype's Module 2 records (fixtures/demo-clinical.ts) onto the demo's stays.
 * Records whose patient has no stay in the demo are skipped.
 */
export function seedPrototypeClinical(clinical: ClinicalDb, id: (prefix: string) => string) {
  const today = mockClock.today();
  const at = (t: ProtoTime) => cairoLocalToUtcIso(addDays(today, -t.day), t.time);
  const encounterOf = (patientId: string | null) =>
    patientId ? clinical.encounters.find((e) => e.patientId === patientId) : undefined;
  const name = (who: { nameAr: string; nameEn: string }) => ({
    ar: who.nameAr,
    en: who.nameEn,
  });

  for (const h of PROTO_HISTORIES) {
    const enc = encounterOf(h.patientId);
    if (!enc) continue;
    clinical.history.push({
      id: id('hist'),
      patientId: h.patientId,
      encounterId: enc.id,
      reasonForVisit: null,
      conditions: h.conditions,
      regularMedication: h.regularMedication,
      allergyDetails: h.allergyDetails || null,
      previousSurgeries: h.previousSurgeries,
      previousGeneralAnesthesia: h.previousGeneralAnesthesia,
      smoker: h.smoker,
      lastOralIntakeAt: at(h.lastOralIntake),
      answeredBy: 'patient',
      answeredByName: enc.patientNameAr,
      recordedByNameAr: h.recordedBy.nameAr,
      recordedByNameEn: h.recordedBy.nameEn,
      recordedAt: at(h.recordedAt),
    });
  }

  for (const n of PROTO_NOTES) {
    const enc = encounterOf(n.patientId);
    if (!enc) continue;
    clinical.notes.push({
      id: id('note'),
      encounterId: enc.id,
      patientId: n.patientId,
      noteType: n.noteType,
      body: n.body,
      remarks: n.remarks,
      authorNameAr: n.author.nameAr,
      authorNameEn: n.author.nameEn,
      notedAt: at(n.notedAt),
      status: 'current',
      amendsNoteId: null,
      amendedByNoteId: null,
      correctionReason: null,
    });
  }

  for (const v of PROTO_VITALS) {
    const enc = encounterOf(v.patientId);
    if (!enc) continue;
    clinical.vitals.push({
      id: id('vit'),
      patientId: v.patientId,
      encounterId: enc.id,
      takenAt: at(v.takenAt),
      context: v.context,
      recordedByNameAr: v.by.nameAr,
      recordedByNameEn: v.by.nameEn,
      tempC: v.tempC,
      pulse: v.pulse,
      bpSys: v.bpSys,
      bpDia: v.bpDia,
      rr: v.rr,
      spo2: v.spo2,
      urineMl: v.urineMl,
    });
  }

  for (const m of PROTO_MED_ORDERS) {
    const enc = encounterOf(m.patientId);
    const item = clinicalReference.medications.find((i) => i.code === m.itemCode);
    if (!enc || !item) continue;
    const orderId = id('mo');
    clinical.medicationOrders.push({
      id: orderId,
      encounterId: enc.id,
      patientId: m.patientId,
      itemCode: item.code,
      itemNameAr: item.nameAr,
      itemNameEn: item.nameEn,
      dose: m.dose,
      doseUnit: item.doseUnit,
      route: m.route,
      frequencyCode: m.frequencyCode,
      prn: false,
      prnIndication: null,
      startsAt: at(m.startsAt),
      stopsAt: null,
      instructions: m.instructions,
      status: 'active',
      orderedByNameAr: m.orderedBy.nameAr,
      orderedByNameEn: m.orderedBy.nameEn,
      orderedAt: at(m.startsAt),
      stopReason: null,
      allergyOverrideReason: null,
      rowVersion: 1,
    });
    const dose = (scheduled: ProtoTime): S['MedicationAdministration'] => ({
      id: `adm-${orderId}-${at(scheduled)}`,
      orderId,
      scheduledAt: at(scheduled),
      status: 'due',
      givenAt: null,
      recordedByNameAr: null,
      recordedByNameEn: null,
      reason: null,
      batchRef: null,
      barcodeConfirmed: false,
      usageId: null,
      rowVersion: 1,
    });
    for (const g of m.given)
      clinical.administrations.push({
        ...dose(g.scheduled),
        status: 'given',
        givenAt: at(g.givenAt),
        recordedByNameAr: g.by.nameAr,
        recordedByNameEn: g.by.nameEn,
        batchRef: g.batch,
        rowVersion: 2,
      });
    for (const d of m.due) clinical.administrations.push(dose(d));
  }

  for (const o of PROTO_DIAGNOSTIC_ORDERS) {
    const enc = encounterOf(o.patientId);
    if (!enc) continue;
    const resultedAt = at(o.requestedAt);
    clinical.orders.push({
      id: id('ord'),
      encounterId: enc.id,
      patientId: o.patientId,
      patientNameAr: enc.patientNameAr,
      patientNameEn: enc.patientNameEn,
      patientMrn: enc.patientMrn,
      orderType: o.orderType,
      testCode: o.testCode,
      testNameAr: o.testNameAr,
      testNameEn: o.testNameEn,
      priority: 'routine',
      clinicalNote: null,
      requestedByNameAr: o.requestedBy.nameAr,
      requestedByNameEn: o.requestedBy.nameEn,
      requestedAt: at(o.requestedAt),
      status: 'resulted',
      result: {
        value: null,
        valueText: o.imaging ? null : o.resultText,
        unit: null,
        reportText: o.imaging ? o.resultText : null,
        fileName: null,
        file: null,
        resultedAt,
        resultedByNameAr: 'فني المعمل',
        resultedByNameEn: 'Lab technician',
        abnormal: o.critical,
        critical: o.critical,
        acknowledgedAt: o.acknowledgedBy ? resultedAt : null,
        acknowledgedByNameAr: o.acknowledgedBy?.nameAr ?? null,
        acknowledgedByNameEn: o.acknowledgedBy?.nameEn ?? null,
      },
      cancelReason: null,
      rowVersion: o.acknowledgedBy ? 3 : 2,
    });
  }

  const caseIds = new Map<string, string>();
  for (const c of PROTO_CASES) {
    const enc = encounterOf(c.patientId);
    if (!enc || !c.patientId) continue;
    const caseId = id('case');
    caseIds.set(c.key, caseId);
    const time = (hhmm: string | undefined) => (hhmm ? at({ day: 0, time: hhmm }) : null);
    clinical.cases.push({
      id: caseId,
      patientId: c.patientId,
      patientNameAr: enc.patientNameAr,
      patientNameEn: enc.patientNameEn,
      patientMrn: enc.patientMrn,
      encounterId: enc.id,
      procedureText: c.procedureText,
      orRoom: c.orRoom,
      plannedStart: at(c.plannedStart),
      status: c.status,
      source: c.source,
      times: {
        inOrAt: time(c.times.inOrAt),
        anesthesiaStartAt: time(c.times.anesthesiaStartAt),
        incisionAt: time(c.times.incisionAt),
        closureAt: time(c.times.closureAt),
        outOrAt: time(c.times.outOrAt),
      },
      complexity: c.complexity,
      anesthesiaType: c.anesthesiaType,
      asaClass: c.asaClass,
      team: c.team.map((m) => ({
        staffId: m.who.id,
        role: m.role,
        nameAr: m.who.nameAr,
        nameEn: m.who.nameEn,
      })),
      closureOverrideReason: null,
      lastPacuAssessedAt: null,
      lastAldreteTotal: null,
      safetyOverrides: [],
      cancelReason: null,
      sterilityIndicatorLot: c.sterilityIndicatorLot,
      pacuHandover: c.pacuHandover
        ? {
            consciousness: c.pacuHandover.consciousness,
            hasPacking: c.pacuHandover.hasPacking,
            hasDrain: c.pacuHandover.hasDrain,
            labsHanded: c.pacuHandover.labsHanded,
            imagingHanded: c.pacuHandover.imagingHanded,
            notes: c.pacuHandover.notes,
            orNurseNameAr: c.pacuHandover.orNurse.nameAr,
          }
        : null,
      rowVersion: 1,
    });
    if (c.counts.length) {
      const verifier = c.countVerifiedBy;
      clinical.counts[caseId] = {
        lines: c.counts.map((l) => ({
          id: id('cnt'),
          itemType: l.itemType,
          initialCount: l.initial,
          addedCount: l.added,
          closingCount: l.closing,
          finalCount: l.final,
          rowVersion: 1,
        })),
        signOff:
          verifier && c.times.closureAt
            ? {
                countedByNameAr: verifier.nameAr,
                countedByNameEn: verifier.nameEn,
                verifiedByNameAr: verifier.nameAr,
                verifiedByNameEn: verifier.nameEn,
                signedAt: at({ day: 0, time: c.times.closureAt }),
                discrepancy: false,
                overrideReason: null,
              }
            : null,
      };
    }
  }

  for (const p of PROTO_PACU) {
    const caseId = caseIds.get(p.caseKey);
    if (!caseId) continue;
    clinical.pacu.push({
      id: id('pacu'),
      caseId,
      assessedAt: at(p.at),
      activity: p.activity,
      respiration: p.respiration,
      circulation: p.circulation,
      consciousness: p.consciousness,
      oxygenSaturation: p.oxygenSaturation,
      total: p.activity + p.respiration + p.circulation + p.consciousness + p.oxygenSaturation,
      pulse: null,
      bpSys: null,
      bpDia: null,
      spo2: null,
      rr: null,
      painScore: p.painScore,
      painIntervention: p.painIntervention,
      assessedByNameAr: p.by.nameAr,
      assessedByNameEn: p.by.nameEn,
    });
  }

  for (const d of PROTO_DELIVERIES) {
    if (!encounterOf(d.patientId)) continue;
    const episodeId = id('preg');
    // The episode is this app's container for a delivery; the prototype gives parity only.
    clinical.pregnancies.push({
      id: episodeId,
      patientId: d.patientId,
      lmp: null,
      edd: null,
      gravida: d.parity + 1,
      para: d.parity,
      previousCsCount: d.previousCsCount,
      status: 'delivered',
      outcome: 'live birth',
      rowVersion: 2,
    });
    const deliveryId = id('del');
    const doc = name(d.doctor);
    clinical.deliveries.push({
      id: deliveryId,
      episodeId,
      patientId: d.patientId,
      caseId: d.caseKey ? (caseIds.get(d.caseKey) ?? null) : null,
      robsonGroup: robsonGroup({
        parity: d.parity,
        previousCsCount: d.previousCsCount,
        fetusCount: d.fetusCount,
        presentation: d.presentation,
        gestationalWeeks: d.gestationalWeeks,
        laborOnset: d.laborOnset,
      }),
      deliveredAt: at(d.deliveredAt),
      mode: d.mode,
      gestationalWeeks: d.gestationalWeeks,
      presentation: d.presentation,
      laborOnset: d.laborOnset,
      fetusCount: d.fetusCount,
      parity: d.parity,
      previousCsCount: d.previousCsCount,
      indicationNotes: d.indicationNotes,
      recordedByNameAr: doc.ar,
      recordedByNameEn: doc.en,
      recordedAt: at(d.deliveredAt),
      newborns: [
        {
          id: id('nb'),
          deliveryId,
          motherPatientId: d.patientId,
          newbornPatientId: null,
          bornAt: at(d.deliveredAt),
          sex: d.newborn.sex,
          weightG: d.newborn.weightG,
          apgar1: d.newborn.apgar1,
          apgar5: d.newborn.apgar5,
          apgar10: d.newborn.apgar10,
          resuscitation: d.newborn.resuscitation,
          anomalies: d.newborn.anomalies,
          footprintFileName: d.newborn.footprintCaptured ? 'footprint.png' : null,
          footprintRight: null,
          footprintLeft: null,
          pediatricianNameAr: d.newborn.pediatrician.nameAr,
          pediatricianNameEn: d.newborn.pediatrician.nameEn,
        },
      ],
    });
  }

  for (const f of PROTO_FORMS) {
    const enc = encounterOf(f.patientId);
    const template = formTemplates.find((t) => t.code === f.templateCode);
    const caseId = f.caseKey ? caseIds.get(f.caseKey) : undefined;
    if (!enc || !template || (f.caseKey && !caseId)) continue;
    const signedAt = at(f.signedAt);
    const formId = id('form');
    clinical.forms.push({
      id: formId,
      templateCode: template.code,
      templateVersion: template.version,
      titleAr: template.titleAr,
      titleEn: template.titleEn,
      patientId: f.patientId,
      encounterId: enc.id,
      caseId: caseId ?? null,
      payload: f.payload,
      status: f.status,
      payloadHash: f.payloadHash,
      createdByNameAr: f.createdBy.nameAr,
      createdByNameEn: f.createdBy.nameEn,
      createdAt: signedAt,
      updatedAt: signedAt,
      signedAt: f.status === 'signed' ? signedAt : null,
      signatures: f.signatures.map((s) => ({
        id: id('sig'),
        signerRole: s.signerRole,
        signerName: s.signerName,
        signerRelation: s.signerRelation,
        signedAt,
        signatureImage: PROTO_SIGNATURE_IMAGE,
        payloadHash: f.payloadHash,
        recordedByNameAr: s.recordedBy.nameAr,
        recordedByNameEn: s.recordedBy.nameEn,
      })),
      amendsFormId: null,
      audit: [
        {
          action: 'created',
          at: signedAt,
          byNameAr: f.createdBy.nameAr,
          byNameEn: f.createdBy.nameEn,
          detail: null,
        },
        ...f.signatures.map((s) => ({
          action: 'signed' as const,
          at: signedAt,
          byNameAr: s.recordedBy.nameAr,
          byNameEn: s.recordedBy.nameEn,
          detail: `${s.signerRole}: ${s.signerName}`,
        })),
      ],
      // Rendered on first download by the simulated document service.
      signedDocument: null,
      rowVersion: 1 + f.signatures.length,
    });
  }
}
