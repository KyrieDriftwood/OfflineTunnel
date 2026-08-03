const PHASES = [
  "Geometry",
  "Injektering",
  "Kartering",
  "Besiktning",
  "Underhall",
];

/**
 * A prototype seam that orchestrates core lifecycle registration behavior.
 */
export class LifecycleRegistrationEngine {
  #hasValidLocalIfc = false;
  #masterContext = null;
  #writablePhase = null;
  #hasUnsavedChanges = false;
  #records = new Map();
  #sequence = 0;
  #replacementModeRecordIds = new Set();

  canAccessTabs() {
    return this.#hasValidLocalIfc;
  }

  initializeFromMaster({
    masterIfcContent,
    masterIdentity,
    fingerprint,
    fingerprintComputationFailed = false,
    alignmentStations = [],
  }) {
    if (!masterIfcContent || !masterIdentity) {
      throw new Error("A valid master IFC context is required");
    }

    const resolvedFingerprint = fingerprintComputationFailed
      ? null
      : typeof fingerprint === "string" && fingerprint.length > 0
        ? fingerprint
        : this.#computeFingerprint(masterIfcContent);

    this.#initializeMasterContext(
      "master-ifc",
      masterIdentity,
      resolvedFingerprint,
      alignmentStations,
    );
  }

  bootstrapFromXmlAlignment(xmlAlignmentText) {
    if (!xmlAlignmentText || !xmlAlignmentText.includes("<Alignment")) {
      throw new Error("Invalid XML alignment payload");
    }

    this.#initializeMasterContext("xml-converted", "bootstrapped-master", null, []);

    return {
      ifcVersion: this.#masterContext.ifcVersion,
      alignmentSource: this.#masterContext.alignmentSource,
    };
  }

  beginPhaseWrite(phase) {
    this.#assertValidPhase(phase);
    this.#assertContextReady();
    this.#writablePhase = phase;
  }

  getWritablePhase() {
    return this.#writablePhase;
  }

  trySwitchWritablePhase(nextPhase, hasUnsavedChanges) {
    this.#assertValidPhase(nextPhase);
    this.#assertContextReady();

    if (hasUnsavedChanges || this.#hasUnsavedChanges) {
      return {
        switched: false,
        reason: "unsaved-changes",
      };
    }

    this.#writablePhase = nextPhase;
    return {
      switched: true,
      reason: null,
    };
  }

  registerFromPlan({ phase, x, y }) {
    this.#assertWritablePhase(phase);
    return this.#registerFromProjectedCoordinates(phase, x, y);
  }

  registerFromSection({ phase, x, y }) {
    this.#assertWritablePhase(phase);
    return this.#registerFromProjectedCoordinates(phase, x, y);
  }

  registerFromText({ phase, textPosition }) {
    this.#assertWritablePhase(phase);

    const parsed = this.#parseTextPosition(textPosition);
    if (!parsed) {
      return null;
    }

    if (!this.#isInsideUnfoldedTunnel(parsed.station, parsed.offset)) {
      return null;
    }

    return this.#createRecord(phase, parsed);
  }

  markChangesSaved() {
    this.#hasUnsavedChanges = false;
    for (const record of this.#records.values()) {
      record.isDirty = false;
    }
  }

  #registerFromProjectedCoordinates(phase, x, y) {
    if (!this.#isInsideUnfoldedTunnel(x, y)) {
      return null;
    }

    const corePoint = this.#projectToAlignment(x, y);
    return this.#createRecord(phase, corePoint);
  }

  #createRecord(phase, corePoint) {
    const id = this.#nextRecordId();
    const record = {
      id,
      phase,
      corePoint,
      textPosition: this.#formatTextPosition(corePoint),
      minimumRecordData: true,
      isDirty: true,
    };

    this.#records.set(id, record);
    this.#hasUnsavedChanges = true;
    return this.#cloneRecord(record);
  }

  updatePositionFromText(recordId, textPosition) {
    const record = this.#records.get(recordId);
    if (!record) {
      throw new Error("Record not found");
    }

    const parsed = this.#parseTextPosition(textPosition);
    if (!parsed) {
      return {
        accepted: false,
        reason: "invalid-text-position",
      };
    }

    const isNoOp =
      record.corePoint !== null
      && record.corePoint.station === parsed.station
      && record.corePoint.offset === parsed.offset;
    if (isNoOp) {
      return {
        accepted: false,
        reason: "no-change",
        record: this.#cloneRecord(record),
      };
    }

    record.corePoint = parsed;
    record.textPosition = this.#formatTextPosition(parsed);
    record.isDirty = true;
    this.#hasUnsavedChanges = true;
    this.#replacementModeRecordIds.delete(recordId);

    return {
      accepted: true,
      reason: null,
      record: this.#cloneRecord(record),
    };
  }

  deletePosition(recordId, confirmed) {
    const record = this.#records.get(recordId);
    if (!record) {
      throw new Error("Record not found");
    }

    if (!confirmed) {
      return {
        deleted: false,
      };
    }

    record.corePoint = null;
    record.textPosition = null;
    record.isDirty = true;
    this.#hasUnsavedChanges = true;
    this.#replacementModeRecordIds.add(recordId);

    return {
      deleted: true,
    };
  }

  isInReplacementPlacementMode(recordId) {
    return this.#replacementModeRecordIds.has(recordId);
  }

  getRecord(recordId) {
    const record = this.#records.get(recordId);
    if (!record) {
      return undefined;
    }
    return this.#cloneRecord(record);
  }

  exportDelta(unverifiedReasonCode) {
    this.#assertContextReady();

    const fingerprint = this.#masterContext?.fingerprint ?? null;
    const unverifiedSource = !fingerprint;
    const changedRecords = [...this.#records.values()].filter((record) => record.isDirty);

    return {
      metadata: {
        masterIdentity: this.#masterContext?.masterIdentity ?? null,
        masterFingerprint: fingerprint,
        unverifiedSource,
        unverifiedReasonCode: unverifiedSource ? unverifiedReasonCode : null,
      },
      records: changedRecords.map((record) => this.#cloneRecord(record)),
    };
  }

  #initializeMasterContext(alignmentSource, masterIdentity, fingerprint, alignmentStations) {
    this.#masterContext = {
      ifcVersion: "IFC4.4",
      alignmentSource,
      masterIdentity,
      fingerprint,
      alignmentStations,
      readOnly: true,
    };
    this.#hasValidLocalIfc = true;
  }

  #assertContextReady() {
    if (!this.#hasValidLocalIfc) {
      throw new Error("No valid local IFC context");
    }
  }

  #assertValidPhase(phase) {
    if (!PHASES.includes(phase)) {
      throw new Error(`Unknown phase: ${phase}`);
    }
  }

  #assertWritablePhase(phase) {
    this.#assertContextReady();
    this.#assertValidPhase(phase);

    if (this.#writablePhase !== phase) {
      throw new Error(`Phase ${phase} is not writable`);
    }
  }

  #isInsideUnfoldedTunnel(x, y) {
    const insideX = Number.isFinite(x) && x >= 0 && x <= 1000;
    const insideY = Number.isFinite(y) && y >= -100 && y <= 100;

    return insideX && insideY;
  }

  #projectToAlignment(x, y) {
    const stations = this.#masterContext?.alignmentStations ?? [];
    if (!Array.isArray(stations) || stations.length === 0) {
      return {
        station: x,
        offset: y,
      };
    }

    let nearestStation = stations[0];
    let nearestDistance = Math.abs(x - nearestStation);

    for (let index = 1; index < stations.length; index += 1) {
      const candidate = stations[index];
      if (!Number.isFinite(candidate)) {
        continue;
      }

      const distance = Math.abs(x - candidate);
      const hasSmallerDistance = distance < nearestDistance;
      const isTieAndLowerStation = distance === nearestDistance && candidate < nearestStation;

      if (hasSmallerDistance || isTieAndLowerStation) {
        nearestStation = candidate;
        nearestDistance = distance;
      }
    }

    return {
      station: nearestStation,
      offset: y,
    };
  }

  #computeFingerprint(sourceText) {
    let hash = 5381;
    for (let index = 0; index < sourceText.length; index += 1) {
      hash = (hash * 33) ^ sourceText.charCodeAt(index);
    }
    return `fp-${(hash >>> 0).toString(16)}`;
  }

  #formatTextPosition({ station, offset }) {
    const stationInt = Math.trunc(station);
    return `${stationInt}+000, ${offset.toFixed(3)}`;
  }

  #parseTextPosition(text) {
    if (typeof text !== "string") {
      return null;
    }

    const match = text.trim().match(/^(\d+)\+000\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (!match) {
      return null;
    }

    const station = Number(match[1]);
    const offset = Number(match[2]);

    if (!Number.isFinite(station) || !Number.isFinite(offset)) {
      return null;
    }

    return { station, offset };
  }

  #nextRecordId() {
    this.#sequence += 1;
    return `rec-${this.#sequence}`;
  }

  #cloneRecord(record) {
    return {
      ...record,
      corePoint: record.corePoint
        ? {
            station: record.corePoint.station,
            offset: record.corePoint.offset,
          }
        : null,
    };
  }
}
