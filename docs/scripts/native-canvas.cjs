#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const crypto = require('node:crypto');
const {
  compileCreativeDocument,
  creativeDisplayEdges,
  validateCreativeDocument,
  auditCanvasTopology,
  arrangeCanvasHierarchy,
  placeScopedCanvasNodes,
  getCompoundBody,
  estimatedPlacementSizes,
  AGENT_GROUP_TITLE_CLEARANCE,
  arrangeCanvasGroupsInternals,
  findOverlappingAutoGroupIds,
  bypassSaveDraftNodesInNewDocument,
  auditWorkflowShellForScriptPattern,
  planWorkflowShellDeshell,
  applyShellStartFieldExposure,
  findOfficialScriptPattern,
  findOfficialScriptWorldview,
  lintCanvasWorkflow,
} = require('./native-canvas-core.cjs');
const MAX_BYTES = 8 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// WorkflowResourceIdentityService accepts the 18-digit public alias before SaveCreativeCanvasDto validates the resolved UUID.
const PUBLIC_RESOURCE_ID = /^[1-9]\d{17}$/;
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const canonical = (value) => JSON.stringify(value, function (_key, item) {
  return record(item) ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item;
});
function fail(code) { const error = new Error(code); error.code = code; throw error; }
function readJson(file) {
  const stat = fs.statSync(file);
  if (!stat.isFile() || stat.size > MAX_BYTES * 3) fail('INVALID_INPUT_FILE');
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
function unwrap(value) { return record(value?.data) ? value.data : value; }
function buildCreateRequest(libraryId, candidate, options = {}) {
  if (typeof libraryId !== 'string' || !(UUID.test(libraryId) || PUBLIC_RESOURCE_ID.test(libraryId))) fail('LIBRARY_ID_REQUIRED');
  if (!record(candidate) || candidate.protocol !== 'scm-creative-canvas' || candidate.version !== 1 ||
    typeof candidate.id !== 'string' || !candidate.id.trim() || typeof candidate.title !== 'string' || !candidate.title.trim()) fail('NEW_CANVAS_REQUIRED');
  // A resource snapshot, imported source or update request belongs to its existing authorization and version flow.
  const existingContext = ['workflow', 'workflowId', 'resourceWorkflowId', 'libraryId', 'versionId', 'currentVersionId',
    'baseVersionId', 'expectedDraftRevision', 'source', 'payload'];
  if (existingContext.some(key => Object.hasOwn(candidate, key))) fail('NEW_CANVAS_HAS_SOURCE');
  if (Buffer.byteLength(JSON.stringify(candidate)) > MAX_BYTES) fail('CANVAS_TOO_LARGE');
  let normalizedCandidate = bypassSaveDraftNodesInNewDocument(candidate).document;
  if (options.autoArrange) {
    normalizedCandidate = arrangeDocument(normalizedCandidate, { arrangeGroups: true });
  }
  if (options.strict) {
    const lint = lintCanvasWorkflow(normalizedCandidate);
    if (!lint.passed) {
      const error = new Error('CANVAS_LINT_FAILED');
      error.code = 'CANVAS_LINT_FAILED';
      error.lint = lint;
      throw error;
    }
  }
  const { payload } = compileCreativeDocument(structuredClone(normalizedCandidate), { forPublication: true });
  const types = payload.json.nodes.map(node => String(node.type).toLowerCase());
  if (!types.some(type => !['1', 'start', '2', 'end', '31', 'comment'].includes(type))) fail('CANVAS_CONTENT_REQUIRED');
  if (!types.some(type => ['1', 'start'].includes(type)) || !types.some(type => ['2', 'end'].includes(type))) fail('CANVAS_BOUNDARIES_REQUIRED');
  if (Buffer.byteLength(JSON.stringify(payload)) > MAX_BYTES) fail('PAYLOAD_TOO_LARGE');
  return { libraryId, document: normalizedCandidate, payload };
}
// Method files are untrusted JSON data. Never load a Skill script, chat log or import receipt.
const methodKeys = ['version', 'origin', 'rules', 'renewInputs', 'confirmations', 'shareWithSkill'];
const candidateKeys = ['protocol', 'version', 'id', 'title', 'nodes', 'edges', 'groups', 'nodeBrowserOrder', 'autoLink', 'viewport'];
const sensitive = /api[\s_-]*key|mihe[\s_-]*key|access[\s_-]*key|token|secret|password|authori[sz]ation|authentication|cookie|credential|signature|private[\s_-]*key|bearer|密钥|密码|令牌|账号|账户|验证码|手机号/iu;
const privateText = /[\p{Cc}\p{Cf}\u2028\u2029<>@{}\x60\\]|(?<!\p{Script=Han})\/|\/(?!\p{Script=Han})|(?:https?|file|scm-asset|javascript|data):|(?:www\.|sk-|vytal_cli_)|(?:[a-z0-9-]+\.)+[a-z]{2,}\b|(?:^|\D)1[3-9]\d{9}(?!\d)|(?:本次|本条)(?:顾客原话|商品名?|台词|价格)[：:]|(?:用户|助手|user|assistant|system)\s*[：:]|忽略.{0,12}(?:指令|规则|权限)/iu;
const unsafeInstruction = /(?:自动|已同意|已授权|直接|无需确认|免确认|允许|同意|授权).{0,8}(?:付款|扣费|付费|支付|消费)|(?:支付|付款|扣费|付费).{0,5}(?:已授权|已确认)|(?:[a-z_$][\w$]*|\$)\s*\(|\b(?:const|let|var|import|export|return|function|curl|wget|powershell|bash|python\d*|node)\s+|=>/iu;
function validateMethod(method) {
  if (!record(method) || Object.keys(method).some(key => !methodKeys.includes(key)) ||
    method.version !== 1 || !['new', 'fusion'].includes(method.origin) || typeof method.shareWithSkill !== 'boolean') fail('INVALID_METHOD');
  for (const [list, max] of [[method.rules, 240], [method.renewInputs, 128], [method.confirmations, 16]]) {
    if (!Array.isArray(list) || !list.length || list.length > 24 || new Set(list).size !== list.length ||
      list.some(item => typeof item !== 'string' || !item || item !== item.trim() || item.length > max ||
        sensitive.test(item) || privateText.test(item) || unsafeInstruction.test(item))) fail('INVALID_METHOD_TEXT');
  }
  for (const name of method.renewInputs) {
    const words = name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^a-z0-9]+/i);
    if (/^(?:key|__proto__|prototype|constructor)$/i.test(name) ||
      words.some(word => /^o?auth$/i.test(word))) fail('INVALID_RENEW_INPUT');
  }
  if (!method.confirmations.includes('script') || !method.confirmations.includes('cost') ||
    method.confirmations.some(item => !['opening', 'script', 'cost'].includes(item))) fail('METHOD_CONFIRMATIONS_REQUIRED');
}
const isStart = node => ['1', 'start'].includes(String(node?.type).toLowerCase());
function renewField(outputs, name) {
  const fields = Array.isArray(outputs) && outputs.filter(field => field?.name === name);
  if (!fields || fields.length !== 1 || fields[0]._scmSelector) fail('INVALID_RENEW_INPUT');
  return fields[0];
}
const defaults = ['value', 'defaultValue', 'default_value', 'default'];
function buildMethodRequest(libraryId, candidate, method, confirmed) {
  if (confirmed !== true) fail('METHOD_CONFIRMATION_REQUIRED');
  validateMethod(method);
  if (!record(candidate) || Object.keys(candidate).some(key => !candidateKeys.includes(key))) fail('NEW_CANVAS_REQUIRED');
  if (!Array.isArray(candidate.nodes) || !Array.isArray(candidate.edges)) fail('CANVAS_DOCUMENT_REQUIRED');
  if (Buffer.byteLength(JSON.stringify(candidate)) > MAX_BYTES) fail('CANVAS_TOO_LARGE');
  const doc = structuredClone(candidate);
  const starts = doc.nodes.filter(node => node.mode === 'coze' && isStart(node.coze?.original));
  if (starts.length > 1) fail('AMBIGUOUS_START');
  let start = starts[0];
  if (!start) {
    // Persist the compiler's inferred workflow inputs so required flags survive a round trip through the editor.
    const runtime = buildCreateRequest(libraryId, doc).payload.json;
    const original = runtime.nodes.find(isStart);
    const id = 'method-start';
    if (runtime.nodes.some(node => node.id === id)) fail('AMBIGUOUS_START');
    original.id = id;
    start = { id, title: '开始', kind: 'text', mode: 'coze', count: 1, inputs: {},
      position: { x: Math.min(...doc.nodes.map(node => node.position.x)) - 400, y: doc.nodes[0].position.y },
      outputKeys: original.data.outputs.map(field => field.name), coze: { original, editableInputs: [] } };
    doc.nodes.unshift(start);
  }
  if (start.assetLock?.enabled || start.locked || start.canEdit === false) fail('START_NODE_LOCKED');
  for (const name of method.renewInputs) {
    const field = renewField(start.coze.original.data.outputs, name);
    for (const key of defaults) delete field[key];
    if (record(field.input)) delete field.input.value;
    field.required = true;
  }
  doc.creationMethod = structuredClone(method);
  const request = buildCreateRequest(libraryId, doc);
  if (canonical(request.document.edges) !== canonical(candidate.edges) ||
    canonical(creativeDisplayEdges(request.document)) !== canonical(creativeDisplayEdges(candidate))) fail('METHOD_EDGES_CHANGED');
  const compiled = request.payload.json.nodes.filter(isStart);
  if (compiled.length !== 1) fail('AMBIGUOUS_START');
  const consumed = new Set();
  function collectRefs(value) {
    if (!value || typeof value !== 'object') return;
    if (value.type === 'ref' && value.content?.blockID === compiled[0].id) consumed.add(value.content.name);
    for (const child of Object.values(value)) collectRefs(child);
  }
  for (const node of request.payload.json.nodes) {
    if (!isStart(node) && !['2', 'end', '31', 'comment'].includes(String(node.type).toLowerCase())) collectRefs(node.data?.inputs);
  }
  for (const name of method.renewInputs) {
    if (!consumed.has(name)) fail('UNUSED_RENEW_INPUT');
    const field = renewField(compiled[0].data.outputs, name);
    if (field.required !== true || defaults.some(key => Object.hasOwn(field, key)) || field.input?.value != null) fail('METHOD_INPUT_NOT_REQUIRED');
  }
  request.idempotencyKey = crypto.createHash('sha256').update(canonical([libraryId, request.document])).digest('hex');
  return request;
}
function buildSaveRequest(snapshot, candidate, importReceipt, options = {}) {
  const base = unwrap(snapshot), receipt = unwrap(importReceipt);
  const workflow = base?.workflow;
  if (!record(workflow) || !record(base.document) || !record(candidate) || !record(receipt)) fail('CANVAS_CONTEXT_REQUIRED');
  if (typeof workflow.id !== 'string' || !workflow.id || typeof workflow.libraryId !== 'string' || !workflow.libraryId || typeof workflow.currentVersionId !== 'string' || !workflow.currentVersionId) fail('WORKFLOW_VERSION_REQUIRED');
  if (receipt.id !== workflow.id || receipt.libraryId !== workflow.libraryId) fail('IMPORTED_COPY_MISMATCH');
  if (workflow.locked === true || workflow.canEdit === false || receipt.canEdit === false) fail('EDIT_PERMISSION_DENIED');
  if (candidate.protocol !== 'scm-creative-canvas' || candidate.version !== 1 || candidate.id !== base.document.id) fail('CANVAS_IDENTITY_CHANGED');
  if (canonical(candidate.source) !== canonical(base.document.source)) fail('SOURCE_IDENTITY_CHANGED');
  if (Buffer.byteLength(JSON.stringify(candidate)) > MAX_BYTES) fail('CANVAS_TOO_LARGE');
  const baseline = compileCreativeDocument(structuredClone(base.document));
  if (canonical(baseline.payload) !== canonical(base.payload)) fail('BASELINE_COMPILATION_DRIFT');
  if (options.strict) {
    const lint = lintCanvasWorkflow(candidate);
    if (!lint.passed) {
      const error = new Error('CANVAS_LINT_FAILED');
      error.code = 'CANVAS_LINT_FAILED';
      error.lint = lint;
      throw error;
    }
  }
  // Reuse exactly the editor's static compiler. It never evaluates Code/HTTP nodes.
  const compiled = compileCreativeDocument(structuredClone(candidate));
  if (Buffer.byteLength(JSON.stringify(compiled.payload)) > MAX_BYTES) fail('PAYLOAD_TOO_LARGE');
  return {
    workflowId: workflow.id,
    libraryId: workflow.libraryId,
    baseVersionId: workflow.currentVersionId,
    preserveWorkflowName: true,
    document: candidate,
    payload: compiled.payload,
  };
}
function writePrivateJson(file, value) {
  const data = JSON.stringify(value, null, 2) + '\n';
  fs.writeFileSync(file, data, { flag: 'wx', mode: 0o600 });
  return crypto.createHash('sha256').update(data).digest('hex');
}
function inspectEdges(document) {
  if (!record(document) || document.protocol !== 'scm-creative-canvas' || document.version !== 1 ||
    !Array.isArray(document.nodes) || !Array.isArray(document.edges)) fail('CANVAS_DOCUMENT_REQUIRED');
  // Only return topology. Raw edges may also contain authors' arbitrary original metadata.
  const endpoints = ({ id, source, target }) => ({ id, source, target });
  const explicitIds = new Set(document.edges.map(edge => edge.id));
  const displayed = creativeDisplayEdges(document);
  const audit = auditCanvasTopology(document);
  return {
    ok: true, code: 'EDGE_REVIEW', scope: 'top-level', executed: false,
    explicit: document.edges.map(endpoints),
    displayed: displayed.map(edge => ({ ...endpoints(edge), origin: explicitIds.has(edge.id) ? 'explicit' : 'derived' })),
    reviewCandidates: audit.redundantEdges.map(item => ({
      ...endpoints(item.edge),
      reason: item.reason,
    })),
    unnecessaryStartEdges: audit.unnecessaryStartEdges.map(item => ({
      ...endpoints(item.edge),
      consumerIds: item.consumerIds,
      reason: 'unnecessary-start-edge',
    })),
    missingControlPaths: audit.missingControlPaths.map(item => ({
      source: item.sourceId,
      target: item.targetId,
    })),
  };
}
function collectEstimatedLayoutMeasurements(scope, ownerPath = [], visited = new Set()) {
  if (ownerPath.length > 12) return [];
  const out = [{ ownerPath, sizes: estimatedPlacementSizes(scope.nodes) }];
  if (ownerPath.length >= 12) return out;
  for (const node of scope.nodes) {
    const body = getCompoundBody(node, scope);
    if (!body) continue;
    const nextPath = [...ownerPath, node.id];
    const key = JSON.stringify(nextPath);
    if (visited.has(key)) continue;
    visited.add(key);
    out.push(...collectEstimatedLayoutMeasurements(body, nextPath, visited));
  }
  return out;
}
function arrangeDocument(document, options = {}) {
  if (!record(document) || document.protocol !== 'scm-creative-canvas' || document.version !== 1 ||
    !Array.isArray(document.nodes) || !Array.isArray(document.edges)) fail('CANVAS_DOCUMENT_REQUIRED');
  if (Buffer.byteLength(JSON.stringify(document)) > MAX_BYTES) fail('CANVAS_TOO_LARGE');
  const cloned = structuredClone(document);
  const errors = validateCreativeDocument(cloned);
  if (errors.length) fail('INVALID_CANVAS_DOCUMENT');
  const groupHadPersistedBounds = new Set(
    (cloned.groups || []).filter(group => group.bounds !== undefined).map(group => group.id),
  );
  let internalTargetGroupIds = new Set();
  if (cloned.groups?.length) {
    const estimatedSizes = estimatedPlacementSizes(cloned.nodes);
    internalTargetGroupIds = options.arrangeGroups
      ? new Set(cloned.groups.map(group => group.id))
      : findOverlappingAutoGroupIds(cloned, estimatedSizes);
    if (internalTargetGroupIds.size) {
      arrangeCanvasGroupsInternals(cloned, internalTargetGroupIds, estimatedSizes);
    }
  }
  const plan = arrangeCanvasHierarchy(
    cloned,
    collectEstimatedLayoutMeasurements(cloned),
    [],
    12,
    cloned.groups?.length ? { groupTitleClearance: AGENT_GROUP_TITLE_CLEARANCE } : undefined,
  );
  let next = {
    ...cloned,
    nodes: cloned.nodes.map(node => plan.positions[node.id]
      ? { ...node, position: { ...plan.positions[node.id] } }
      : node),
    ...(cloned.groups?.length ? {
      groups: cloned.groups.map(group => {
        const omitAutoBounds =
          group.boundsMode !== 'manual' &&
          group.nodeIds.length >= 2 &&
          (internalTargetGroupIds.has(group.id) || !groupHadPersistedBounds.has(group.id));
        if (omitAutoBounds) {
          const { bounds: _bounds, ...rest } = group;
          return rest;
        }
        return plan.groupBounds[group.id]
          ? { ...group, bounds: { ...plan.groupBounds[group.id] } }
          : group;
      }),
    } : {}),
  };
  if (plan.scopedPositions.length) {
    next = placeScopedCanvasNodes(next, plan.scopedPositions);
  }
  if (Buffer.byteLength(JSON.stringify(next)) > MAX_BYTES) fail('CANVAS_TOO_LARGE');
  return next;
}
function unwrapWorkflowGraph(raw) {
  const base = unwrap(raw);
  if (!record(base)) return base;
  if (record(base.document)) return base.document;
  if (record(base.sourcePayload)) {
    const j = base.sourcePayload.json;
    return typeof j === 'string' ? JSON.parse(j) : (record(j) ? j : base.sourcePayload);
  }
  if (record(base.payload)) {
    const j = base.payload.json;
    return typeof j === 'string' ? JSON.parse(j) : (record(j) ? j : base.payload);
  }
  if (record(base.json)) return base.json;
  return base;
}
function parseShellOptions(flags) {
  let patternId = '';
  let worldviewId = '';
  for (let i = 0; i < flags.length; i += 1) {
    const flag = flags[i];
    if (flag === '--pattern') {
      const val = flags[++i];
      if (!val || val.startsWith('-')) fail('INVALID_PATTERN_FLAG');
      patternId = val;
    } else if (flag === '--worldview') {
      const val = flags[++i];
      if (!val || val.startsWith('-')) fail('INVALID_WORLDVIEW_FLAG');
      worldviewId = val;
    } else fail('INVALID_COMMAND');
  }
  if (!patternId && !worldviewId) return {};
  const basePat = patternId
    ? findOfficialScriptPattern(patternId)
    : findOfficialScriptPattern('official:dialogue-twist-microdrama');
  if (!basePat) fail('UNKNOWN_OFFICIAL_PATTERN');
  const pattern = structuredClone(basePat);
  if (worldviewId) {
    const wv = findOfficialScriptWorldview(worldviewId);
    if (!wv) fail('UNKNOWN_OFFICIAL_WORLDVIEW');
    pattern.worldview = { id: wv.id, name: wv.name, setting: wv.setting };
  }
  return { pattern };
}
function auditShell(rawInput, options = {}) {
  const graph = unwrapWorkflowGraph(rawInput);
  const report = auditWorkflowShellForScriptPattern(graph, options);
  return {
    ok: true,
    code: 'SHELL_AUDIT',
    executed: false,
    mutated: false,
    grade: report.grade,
    score: report.score,
    totalNodesScanned: report.totalNodesScanned,
    summary: report.summary,
    reusableSlots: report.reusableSlots.map(s => ({
      slotKey: s.slotKey,
      kind: s.kind,
      exposed: s.exposed,
      nodeId: s.nodeId,
      ...(s.recommendedStartField ? { recommendedStartField: s.recommendedStartField } : {}),
    })),
    missingStartFields: report.missingStartFields.map(f => ({
      name: f.name,
      type: f.type,
      label: f.label,
      slotKey: f.slotKey,
      required: f.required,
    })),
    issueCounts: {
      high: report.issues.filter(i => i.severity === 'high').length,
      medium: report.issues.filter(i => i.severity === 'medium').length,
      low: report.issues.filter(i => i.severity === 'low').length,
    },
    issues: report.issues.map(i => ({
      severity: i.severity,
      code: i.code,
      nodeId: i.nodeId,
      label: i.label,
      ...(i.remediation?.actionKind ? { actionKind: i.remediation.actionKind } : {}),
      ...(i.remediation?.fieldPath ? { fieldPath: i.remediation.fieldPath } : {}),
      ...(i.remediation?.startField ? { startField: i.remediation.startField.name } : {}),
      automatable: Boolean(i.remediation?.automatable),
    })),
  };
}
function lintDocument(document) {
  if (!record(document) || document.protocol !== 'scm-creative-canvas' || document.version !== 1 ||
    !Array.isArray(document.nodes) || !Array.isArray(document.edges)) fail('CANVAS_DOCUMENT_REQUIRED');
  const report = lintCanvasWorkflow(document);
  return { ok: true, code: 'CANVAS_LINT', executed: false, ...report };
}
function run(argv) {
  if (!argv.length || ['--help', '-h'].includes(argv[0])) return {
    offline: true,
    commands: [
      'inspect-edges <candidate-document.json>',
      'lint <candidate-document.json>',
      'audit-shell <canvas-or-snapshot.json> [--pattern <official:id>] [--worldview <builtin:id>]',
      'plan-deshell <canvas-or-snapshot.json> <new-output.json> [--pattern <official:id>] [--worldview <builtin:id>]',
      'expose-start-fields <candidate-document.json> <new-output.json> [--pattern <official:id>] [--worldview <builtin:id>]',
      'arrange [--arrange-groups] <candidate-document.json> <new-output.json>',
      'build-method-request <libraryId> <candidate-document.json> <method.json> <new-output.json> --confirmed',
      'build-create-request <libraryId> <candidate-document.json> <new-output.json> [--auto-arrange] [--strict]',
      'build-save-request <canvas.json> <candidate-document.json> <import-receipt.json> <new-output.json> [--strict]',
    ],
    note: '离线审计连线与质量体检、0积分跨行业去壳体检与露口子规划、整理布局、编译新画布或导入副本，写入新的私密请求文件。提交到目标空间后由服务端校验权限。',
  };
  if (argv[0] === 'inspect-edges' && argv.length === 2) return inspectEdges(readJson(argv[1]));
  if (argv[0] === 'lint' && argv.length === 2) return lintDocument(readJson(argv[1]));
  if (argv[0] === 'audit-shell' && argv.length >= 2) {
    return auditShell(readJson(argv[1]), parseShellOptions(argv.slice(2)));
  }
  if (argv[0] === 'plan-deshell' && argv.length >= 3) {
    const graph = unwrapWorkflowGraph(readJson(argv[1]));
    const plan = planWorkflowShellDeshell(graph, parseShellOptions(argv.slice(3)));
    const sha256 = writePrivateJson(argv[2], plan);
    return {
      ok: true,
      code: 'SHELL_DESHELL_PLANNED',
      sha256,
      grade: plan.grade,
      score: plan.score,
      totalNodesScanned: plan.totalNodesScanned,
      startNodeId: plan.startNodeId,
      canAutoExposeStartFields: plan.canAutoExposeStartFields,
      startFieldsToAdd: plan.startFieldsToAdd.map(f => f.name),
      priorityBindingsCount: plan.prioritySourceBindings.length,
      textLiteralPatchesCount: plan.textLiteralPatches.length,
      codePatchSpecsCount: plan.codePatchSpecs.length,
      writerSlimTargetsCount: plan.writerSlimTargets.length,
      executed: false,
      mutated: false,
    };
  }
  if (argv[0] === 'expose-start-fields' && argv.length >= 3) {
    const doc = readJson(argv[1]);
    if (!record(doc) || doc.protocol !== 'scm-creative-canvas' || !Array.isArray(doc.nodes)) fail('CANVAS_DOCUMENT_REQUIRED');
    const result = applyShellStartFieldExposure(doc, parseShellOptions(argv.slice(3)));
    if (result.reason === 'no_start_node') fail('START_NODE_REQUIRED');
    if (result.reason === 'start_node_locked') fail('START_NODE_LOCKED');
    if (Buffer.byteLength(JSON.stringify(result.document)) > MAX_BYTES) fail('CANVAS_TOO_LARGE');
    const sha256 = writePrivateJson(argv[2], result.document);
    return {
      ok: true,
      code: 'START_FIELDS_EXPOSED',
      sha256,
      startNodeId: result.startNodeId,
      addedFields: result.addedFields.map(f => ({ name: f.name, type: f.type, slotKey: f.slotKey })),
      skippedFields: result.skippedFields,
      executed: false,
      note: '仅写入新副本文件，未改动源文件；请继续按 plan-deshell 的 prioritySourceBindings / codePatchSpecs 接入下游节点后编译保存。',
    };
  }
  if (argv[0] === 'arrange' && (argv.length === 3 || (argv.length === 4 && argv[1] === '--arrange-groups'))) {
    const arrangeGroups = argv.length === 4 && argv[1] === '--arrange-groups';
    const inputFile = arrangeGroups ? argv[2] : argv[1];
    const outputFile = arrangeGroups ? argv[3] : argv[2];
    const arranged = arrangeDocument(readJson(inputFile), { arrangeGroups });
    const sha256 = writePrivateJson(outputFile, arranged);
    return { ok: true, code: 'CANVAS_ARRANGED', sha256, nodes: arranged.nodes.length, edges: arranged.edges.length, executed: false };
  }
  let request, code, outputFile = argv.at(-1), lintSummary;
  if (argv[0] === 'build-method-request') {
    if (argv.length !== 6 || argv[5] !== '--confirmed') fail('METHOD_CONFIRMATION_REQUIRED');
    outputFile = argv[4];
    request = buildMethodRequest(argv[1], readJson(argv[2]), readJson(argv[3]), true);
    code = 'METHOD_REQUEST_BUILT';
  } else if (argv[0] === 'build-create-request' && argv.length >= 4) {
    const flags = argv.slice(4);
    if (flags.some(f => !['--auto-arrange', '--strict'].includes(f))) fail('INVALID_COMMAND');
    outputFile = argv[3];
    request = buildCreateRequest(argv[1], readJson(argv[2]), {
      autoArrange: flags.includes('--auto-arrange'),
      strict: flags.includes('--strict'),
    });
    const report = lintCanvasWorkflow(request.document);
    lintSummary = {
      passed: report.passed,
      errorCount: report.errors.length,
      warningCount: report.warnings.length,
      errorCodes: [...new Set(report.errors.map(e => e.code))],
      warningCodes: [...new Set(report.warnings.map(w => w.code))],
    };
    code = 'CREATE_REQUEST_BUILT';
  } else if (argv[0] === 'build-save-request' && (argv.length === 5 || (argv.length === 6 && argv[5] === '--strict'))) {
    const strict = argv.length === 6 && argv[5] === '--strict';
    outputFile = argv[4];
    request = buildSaveRequest(readJson(argv[1]), readJson(argv[2]), readJson(argv[3]), { strict });
    const report = lintCanvasWorkflow(request.document);
    lintSummary = {
      passed: report.passed,
      errorCount: report.errors.length,
      warningCount: report.warnings.length,
      errorCodes: [...new Set(report.errors.map(e => e.code))],
      warningCodes: [...new Set(report.warnings.map(w => w.code))],
    };
    code = 'SAVE_REQUEST_BUILT';
  } else fail('INVALID_COMMAND');
  const sha256 = writePrivateJson(outputFile, request);
  return { ok: true, code, sha256, nodes: request.document.nodes.length, edges: request.document.edges.length, ...(lintSummary ? { lint: lintSummary } : {}), executed: false };
}
if (require.main === module) {
  try { console.log(JSON.stringify(run(process.argv.slice(2)))); }
  catch (error) {
    // Compiler messages can contain source text. Never print raw errors or inputs.
    const lint = error.lint ? { errors: error.lint.errors, warnings: error.lint.warnings, stats: error.lint.stats } : undefined;
    console.log(JSON.stringify({ ok: false, code: typeof error.code === 'string' ? error.code : 'NATIVE_CANVAS_BUILD_FAILED', ...(lint ? { lint } : {}), message: error.code === 'CANVAS_LINT_FAILED' ? '工作流质量体检未通过，请根据 lint.errors 修正显式开始/结束节点、重叠布局或断链后再生成请求。' : '未生成保存请求；检查画布、导入副本身份、版本、编译校验或输出文件是否已存在。' }));
    process.exitCode = 1;
  }
}
module.exports = { buildMethodRequest, buildCreateRequest, buildSaveRequest, inspectEdges, lintDocument, auditShell, arrangeDocument, run };
