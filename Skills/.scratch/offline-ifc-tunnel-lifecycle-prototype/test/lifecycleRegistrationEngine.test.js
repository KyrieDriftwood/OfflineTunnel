import { test } from "node:test";
import assert from "node:assert/strict";
import { LifecycleRegistrationEngine } from "../src/lifecycleRegistrationEngine.js";

test("tabs are blocked until a valid local IFC context exists", () => {
  const engine = new LifecycleRegistrationEngine();

  assert.equal(engine.canAccessTabs(), false);

  engine.initializeFromMaster({
    masterIfcContent: "ISO-10303-21;...",
    masterIdentity: "master-001",
  });

  assert.equal(engine.canAccessTabs(), true);
});

test("xml bootstrap creates an IFC 4.4 master and enables tab access", () => {
  const engine = new LifecycleRegistrationEngine();

  const result = engine.bootstrapFromXmlAlignment(
    "<Alignment><Name>Main</Name></Alignment>",
  );

  assert.equal(result.ifcVersion, "IFC4.4");
  assert.equal(result.alignmentSource, "xml-converted");
  assert.equal(engine.canAccessTabs(), true);
});

test("phase switching is blocked when unsaved changes exist", () => {
  const engine = new LifecycleRegistrationEngine();

  engine.initializeFromMaster({
    masterIfcContent: "ISO-10303-21;...",
    masterIdentity: "master-001",
  });
  engine.beginPhaseWrite("Injektering");

  const blocked = engine.trySwitchWritablePhase("Kartering", true);

  assert.equal(blocked.switched, false);
  assert.equal(blocked.reason, "unsaved-changes");
  assert.equal(engine.getWritablePhase(), "Injektering");

  const allowed = engine.trySwitchWritablePhase("Kartering", false);
  assert.equal(allowed.switched, true);
  assert.equal(engine.getWritablePhase(), "Kartering");
});

test("registration from plan creates one shared core point and populates text", () => {
  const engine = new LifecycleRegistrationEngine();

  engine.initializeFromMaster({
    masterIfcContent: "ISO-10303-21;...",
    masterIdentity: "master-001",
  });
  engine.beginPhaseWrite("Injektering");

  const record = engine.registerFromPlan({
    phase: "Injektering",
    x: 10,
    y: 5,
  });

  assert.deepEqual(record.corePoint, { station: 10, offset: 5 });
  assert.equal(record.textPosition, "10+000, 5.000");
});

test("registration from section uses same shared core point model", () => {
  const engine = new LifecycleRegistrationEngine();

  engine.initializeFromMaster({
    masterIfcContent: "ISO-10303-21;...",
    masterIdentity: "master-001",
  });
  engine.beginPhaseWrite("Injektering");

  const record = engine.registerFromSection({
    phase: "Injektering",
    x: 11,
    y: -2,
  });

  assert.deepEqual(record.corePoint, { station: 11, offset: -2 });
  assert.equal(record.textPosition, "11+000, -2.000");
});

test("registration from text creates a record when text position is valid", () => {
  const engine = new LifecycleRegistrationEngine();

  engine.initializeFromMaster({
    masterIfcContent: "ISO-10303-21;...",
    masterIdentity: "master-001",
  });
  engine.beginPhaseWrite("Injektering");

  const record = engine.registerFromText({
    phase: "Injektering",
    textPosition: "23+000, 1.250",
  });

  assert.deepEqual(record.corePoint, { station: 23, offset: 1.25 });
  assert.equal(record.textPosition, "23+000, 1.250");
});

test("out-of-bounds registration input is ignored", () => {
  const engine = new LifecycleRegistrationEngine();

  engine.initializeFromMaster({
    masterIfcContent: "ISO-10303-21;...",
    masterIdentity: "master-001",
  });
  engine.beginPhaseWrite("Injektering");

  const result = engine.registerFromPlan({
    phase: "Injektering",
    x: -1,
    y: 0,
  });

  assert.equal(result, null);
});

test("invalid text position keeps the last valid core point", () => {
  const engine = new LifecycleRegistrationEngine();

  engine.initializeFromMaster({
    masterIfcContent: "ISO-10303-21;...",
    masterIdentity: "master-001",
  });
  engine.beginPhaseWrite("Injektering");

  const record = engine.registerFromPlan({
    phase: "Injektering",
    x: 20,
    y: 2,
  });

  const result = engine.updatePositionFromText(record.id, "abc");
  const stored = engine.getRecord(record.id);

  assert.equal(result.accepted, false);
  assert.equal(result.reason, "invalid-text-position");
  assert.deepEqual(stored?.corePoint, { station: 20, offset: 2 });
});

test("no-op text update keeps existing position and returns warning", () => {
  const engine = new LifecycleRegistrationEngine();

  engine.initializeFromMaster({
    masterIfcContent: "ISO-10303-21;...",
    masterIdentity: "master-001",
  });
  engine.beginPhaseWrite("Injektering");

  const record = engine.registerFromText({
    phase: "Injektering",
    textPosition: "20+000, 2.000",
  });

  const result = engine.updatePositionFromText(record.id, "20+000, 2.000");
  const stored = engine.getRecord(record.id);

  assert.equal(result.accepted, false);
  assert.equal(result.reason, "no-change");
  assert.deepEqual(stored?.corePoint, { station: 20, offset: 2 });
});

test("delete position requires confirmation and then enters replacement mode", () => {
  const engine = new LifecycleRegistrationEngine();

  engine.initializeFromMaster({
    masterIfcContent: "ISO-10303-21;...",
    masterIdentity: "master-001",
  });
  engine.beginPhaseWrite("Injektering");

  const record = engine.registerFromPlan({
    phase: "Injektering",
    x: 12,
    y: 1,
  });

  const denied = engine.deletePosition(record.id, false);
  assert.equal(denied.deleted, false);

  const accepted = engine.deletePosition(record.id, true);
  assert.equal(accepted.deleted, true);
  assert.equal(engine.getRecord(record.id)?.corePoint, null);
  assert.equal(engine.isInReplacementPlacementMode(record.id), true);
});

test("delta export includes fingerprint when available", () => {
  const engine = new LifecycleRegistrationEngine();

  engine.initializeFromMaster({
    masterIfcContent: "ISO-10303-21;...",
    masterIdentity: "master-abc",
    fingerprint: "fp-123",
  });
  engine.beginPhaseWrite("Injektering");
  engine.registerFromPlan({ phase: "Injektering", x: 5, y: 0 });

  const delta = engine.exportDelta("fingerprint-missing");

  assert.equal(delta.metadata.unverifiedSource, false);
  assert.equal(delta.metadata.masterFingerprint, "fp-123");
  assert.equal(delta.records.length, 1);
});

test("delta export marks unverified source when fingerprint is unavailable", () => {
  const engine = new LifecycleRegistrationEngine();

  engine.initializeFromMaster({
    masterIfcContent: "ISO-10303-21;...",
    masterIdentity: "master-abc",
    fingerprintComputationFailed: true,
  });
  engine.beginPhaseWrite("Injektering");
  engine.registerFromPlan({ phase: "Injektering", x: 5, y: 0 });

  const delta = engine.exportDelta("fingerprint-missing");

  assert.equal(delta.metadata.unverifiedSource, true);
  assert.equal(delta.metadata.unverifiedReasonCode, "fingerprint-missing");
});

test("master fingerprint is computed from IFC content when missing", () => {
  const engine = new LifecycleRegistrationEngine();

  engine.initializeFromMaster({
    masterIfcContent: "ISO-10303-21;MASTER-A",
    masterIdentity: "master-abc",
  });
  engine.beginPhaseWrite("Injektering");
  engine.registerFromPlan({ phase: "Injektering", x: 5, y: 0 });

  const delta = engine.exportDelta("fingerprint-missing");

  assert.equal(typeof delta.metadata.masterFingerprint, "string");
  assert.ok(delta.metadata.masterFingerprint.length > 0);
  assert.equal(delta.metadata.unverifiedSource, false);
});

test("projection chooses nearest alignment station", () => {
  const engine = new LifecycleRegistrationEngine();

  engine.initializeFromMaster({
    masterIfcContent: "ISO-10303-21;...",
    masterIdentity: "master-001",
    alignmentStations: [0, 10, 20],
  });
  engine.beginPhaseWrite("Injektering");

  const record = engine.registerFromPlan({
    phase: "Injektering",
    x: 9,
    y: 1,
  });

  assert.deepEqual(record.corePoint, { station: 10, offset: 1 });
});

test("projection tie-break chooses lowest station", () => {
  const engine = new LifecycleRegistrationEngine();

  engine.initializeFromMaster({
    masterIfcContent: "ISO-10303-21;...",
    masterIdentity: "master-001",
    alignmentStations: [0, 10],
  });
  engine.beginPhaseWrite("Injektering");

  const record = engine.registerFromPlan({
    phase: "Injektering",
    x: 5,
    y: 1,
  });

  assert.deepEqual(record.corePoint, { station: 0, offset: 1 });
});

test("phase write is rejected when registering in a non-writable phase", () => {
  const engine = new LifecycleRegistrationEngine();

  engine.initializeFromMaster({
    masterIfcContent: "ISO-10303-21;...",
    masterIdentity: "master-001",
  });
  engine.beginPhaseWrite("Injektering");

  assert.throws(
    () =>
      engine.registerFromPlan({
        phase: "Kartering",
        x: 1,
        y: 1,
      }),
    /not writable/,
  );
});

test("phase switch stays blocked while engine has unsaved changes", () => {
  const engine = new LifecycleRegistrationEngine();

  engine.initializeFromMaster({
    masterIfcContent: "ISO-10303-21;...",
    masterIdentity: "master-001",
  });
  engine.beginPhaseWrite("Injektering");
  engine.registerFromPlan({ phase: "Injektering", x: 40, y: 3 });

  const blocked = engine.trySwitchWritablePhase("Kartering", false);
  assert.equal(blocked.switched, false);
  assert.equal(blocked.reason, "unsaved-changes");

  engine.markChangesSaved();

  const allowed = engine.trySwitchWritablePhase("Kartering", false);
  assert.equal(allowed.switched, true);
});
