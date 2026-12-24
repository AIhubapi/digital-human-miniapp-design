#!/usr/bin/env node
'use strict';

// Public offline orchestration & timing operator kit (Node >= 18, 0 external deps).
// Mirrors core timing, subtitle mutual-exclusion, 1080p typography formulas,
// free-animation/audio whitelists, AV rhythm tiers, and explainer shot planning
// without any private asset IDs, local paths, or external network calls.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const FREE_TEXT_INTRO_ANIMS = Object.freeze([
  '左上弹入', '右上弹入', '弹入', '放大', '轻微放大', '渐显', '向右滑动', '向左滑动',
  '向上滑动', '向下滑动', '滑动上升', '随机飞入', '向下飞入', '闪动', '打字机_I', '打字机_II',
  '复古打字机', '居中打字', '向下露出', '波浪弹入', '弹性伸缩', '随机弹跳',
]);

const FREE_TEXT_OUTRO_ANIMS = Object.freeze([
  '渐隐', '缩小', '弹出', '左上弹出', '右上弹出', '向左滑动', '向右滑动', '闪动', '随机飞出',
]);

const VIP_ANIM_REPLACEMENTS = Object.freeze({
  向上弹入: '弹入',
  飞入: '随机飞入',
  放大震动: '放大',
  逐字弹跳: '随机弹跳',
  飞出: '随机飞出',
  背景滑入: '向左滑动',
});

const VIP_AUDIO_EFFECTS = Object.freeze(['人声增强3', '人声增强2', '人声增强1']);

const AV_RHYTHM_TIERS = Object.freeze({
  commentary_restrained: Object.freeze({
    id: 'commentary_restrained',
    label: '纯口播/观点/商评克制档',
    maxTransitionRatio: 0.25,
    maxSfxTotal: 4,
    maxSfxCategories: 2,
    whooshLowMidMinRatio: 0.2,
    sfxMaxRelativeToVoiceDb: -4.0,
    forbidDoubleTransitionAndIntro: true,
    forbidTrailingDanglingTransition: true,
  }),
  craft_asmr: Object.freeze({
    id: 'craft_asmr',
    label: '写实物理工艺/ASMR拟音档',
    maxTransitionRatio: 0.35,
    maxSfxTotal: null,
    maxSfxCategories: null,
    requireAntonymExclusion: true,
    forbidDoubleTransitionAndIntro: true,
    forbidTrailingDanglingTransition: true,
  }),
  dialogue_comedy: Object.freeze({
    id: 'dialogue_comedy',
    label: '多角色情景短剧/漫剧高能张力档',
    maxShortLineAllocSec: 4.0,
    maxShortLineChars: 6,
    targetCharsPer10s: Object.freeze([42, 48]),
    maxSpeakerGapMs: 150,
    cutsPer10s: Object.freeze([2, 3]),
    requireEmptyCaptionGuard: true,
    forbidTrailingDanglingTransition: true,
  }),
});

const SAFE_ZONES = Object.freeze({
  '16x9_1080p': {
    width: 1920,
    height: 1080,
    singleLineSubY: -860,
    cinemaSubY: -885,
    bilingualCnY: -660,
    bilingualEnY: -900,
    bilingualMinDeltaY: 240,
    calloutMinY: -180,
    hookY: 40,
    bumperY: 80,
    breakdownCardY: 140,
    disclaimerY: 930,
  },
  '9x16_1080p': {
    width: 1080,
    height: 1920,
    bottomSubY: -920,
    bottomSubRange: [-960, -880],
    calloutY: 680,
    calloutRange: [640, 720],
    maxCharsPerLine: 12,
  },
});

const DEFAULT_ALIGN_MODES = Object.freeze({
  impact_peak: { sceneOffsetMs: 0, anchorOf: (s) => Math.max(s.onsetMs || 0, (s.peakMs || 0) - 25) },
  onset: { sceneOffsetMs: 0, anchorOf: (s) => s.onsetMs || 0 },
  cross_cut: { sceneOffsetMs: 0, anchorOf: (s) => Math.max(s.onsetMs || 0, (s.peakMs || 0) - 40) },
  build_to_cut: { sceneOffsetMs: 0, anchorOf: (s) => s.peakMs || 0 },
  post_reaction: { sceneOffsetMs: 90, anchorOf: (s) => s.onsetMs || 0 },
});

function scaleTransformY(refY, targetHeight, refHeight = 720) {
  if (!Number.isFinite(refY) || !Number.isFinite(targetHeight) || !Number.isFinite(refHeight) || refHeight <= 0) {
    const err = new Error('缩放坐标参数必须为有限数值且基准高度大于 0');
    err.code = 'INVALID_HEIGHT_SCALE_INPUT';
    throw err;
  }
  return Math.round(refY * (targetHeight / refHeight));
}

/** Convert normalized canvas transform (tx, ty) to 1920x1080 pixel center coordinates. */
function transformTo1080pCenter(tx, ty) {
  const nx = Number(tx);
  const ny = Number(ty);
  if (!Number.isFinite(nx) || !Number.isFinite(ny)) {
    const err = new Error('tx 与 ty 必须为有限数值');
    err.code = 'INVALID_TRANSFORM_INPUT';
    throw err;
  }
  return {
    x_ctr: Number((960 + 0.5 * nx).toFixed(4)),
    y_ctr: Number((540 - 0.5 * ny).toFixed(4)),
    tx: nx,
    ty: ny,
    canvasWidth: 1920,
    canvasHeight: 1080,
  };
}

/** Convert logical line spacing to timeline line_spacing value: 0.02 + 0.05 * ls. */
function calcLineSpacingJy(ls) {
  const n = Number(ls);
  if (!Number.isFinite(n)) {
    const err = new Error('行距参数 ls 必须为有限数值');
    err.code = 'INVALID_SPACING_INPUT';
    throw err;
  }
  return Number((0.02 + 0.05 * n).toFixed(6));
}

/** Convert logical character spacing to timeline letter_spacing value: 0.05 * cs. */
function calcLetterSpacingJy(cs) {
  const n = Number(cs);
  if (!Number.isFinite(n)) {
    const err = new Error('字距参数 cs 必须为有限数值');
    err.code = 'INVALID_SPACING_INPUT';
    throw err;
  }
  return Number((0.05 * n).toFixed(6));
}

/** Check 0.82W subtitle wrap threshold and double/single-line height ratio >= 0.85 anti-shrink guard. */
function checkSubtitleWrapAndShrink({ singleLineHeight, doubleLineHeight, textWidthPx, canvasWidth = 1920 } = {}) {
  const width = Number(canvasWidth);
  if (!Number.isFinite(width) || width <= 0) {
    const err = new Error('canvasWidth 必须为有限正数');
    err.code = 'INVALID_CANVAS_WIDTH';
    throw err;
  }
  const wrapLimitPx = Number((width * 0.82).toFixed(2));
  const hasWidth = textWidthPx !== undefined && textWidthPx !== null && Number.isFinite(Number(textWidthPx));
  const widthPx = hasWidth ? Number(textWidthPx) : null;
  const exceedsWrapWidth = hasWidth ? widthPx > wrapLimitPx : false;
  const widthRatio = hasWidth ? Number((widthPx / width).toFixed(4)) : null;

  const hasSingle = singleLineHeight !== undefined && singleLineHeight !== null && Number.isFinite(Number(singleLineHeight)) && Number(singleLineHeight) > 0;
  const hasDouble = doubleLineHeight !== undefined && doubleLineHeight !== null && Number.isFinite(Number(doubleLineHeight)) && Number(doubleLineHeight) > 0;
  const heightRatio = hasSingle && hasDouble ? Number((Number(doubleLineHeight) / Number(singleLineHeight)).toFixed(4)) : null;
  const abnormalShrink = heightRatio !== null ? heightRatio < 0.85 : false;

  return {
    ok: !exceedsWrapWidth && !abnormalShrink,
    canvasWidth: width,
    wrapLimitPx,
    widthRatio,
    exceedsWrapWidth,
    heightRatio,
    minHeightRatio: 0.85,
    abnormalShrink,
  };
}

function sanitizeAnimationKey(key, direction = 'in') {
  const k = String(key || '').trim();
  if (!k) return { key: direction === 'in' ? '弹入' : '渐隐', replaced: false, original: k };
  if (Object.hasOwn(VIP_ANIM_REPLACEMENTS, k)) {
    return { key: VIP_ANIM_REPLACEMENTS[k], replaced: true, original: k, reason: 'VIP_ANIM_REPLACED_WITH_FREE' };
  }
  const pool = direction === 'in' ? FREE_TEXT_INTRO_ANIMS : FREE_TEXT_OUTRO_ANIMS;
  return { key: k, replaced: false, verifiedFree: pool.includes(k), original: k };
}

/** Deterministic SFX alignment: audioStartMs = T0 - anchorMs + sceneOffsetMs with opening headroom & 50ms gap guard. */
function planSfxTrack(bank, cues, options = {}) {
  if (!bank || typeof bank !== 'object' || Array.isArray(bank)) {
    const err = new Error('缺少必需的音效校准表 bank 对象');
    err.code = 'CALIBRATED_SFX_BANK_REQUIRED';
    throw err;
  }
  if (cues !== undefined && cues !== null && !Array.isArray(cues)) {
    const err = new Error('cues 必须为数组');
    err.code = 'INVALID_SFX_CUES';
    throw err;
  }
  const opts = options && typeof options === 'object' && !Array.isArray(options) ? options : {};
  const minGapMs = Number(opts.minGapMs) || 50;
  const supportsSourceStart = Boolean(opts.supportsSourceStart);
  const targetPeakDbfs = Number.isFinite(opts.targetPeakDbfs) ? opts.targetPeakDbfs : -14;
  const safeCues = (cues || []).filter((c) => c && typeof c === 'object' && !Array.isArray(c));
  const sorted = [...safeCues].sort((a, b) => Number(a.atMs) - Number(b.atMs));
  const placed = [];
  const skipped = [];

  for (const cue of sorted) {
    const slot = String(cue.slot || '');
    const spec = Object.hasOwn(bank, slot) ? bank[slot] : null;
    if (!spec || typeof spec !== 'object' || spec.disabled) {
      skipped.push({ atMs: cue.atMs, slot, reason: 'SLOT_DISABLED_OR_MISSING' });
      continue;
    }
    const modeName = String(spec.alignMode || 'impact_peak');
    const modeDef = Object.hasOwn(DEFAULT_ALIGN_MODES, modeName)
      ? DEFAULT_ALIGN_MODES[modeName]
      : DEFAULT_ALIGN_MODES.impact_peak;
    const anchorMs = Number.isFinite(spec.anchorMs) ? spec.anchorMs : modeDef.anchorOf(spec);
    const sceneOffsetMs = Number.isFinite(cue.sceneOffsetMs)
      ? cue.sceneOffsetMs
      : Number.isFinite(spec.sceneOffsetMs) ? spec.sceneOffsetMs : modeDef.sceneOffsetMs;
    const t0 = Number(cue.atMs) || 0;
    const rawStartMs = t0 - anchorMs + sceneOffsetMs;
    let startMs = rawStartMs;
    let sourceStartMs = 0;

    if (rawStartMs < 0) {
      const deficitMs = Math.abs(rawStartMs);
      if (deficitMs > 180) {
        if (supportsSourceStart && deficitMs < (spec.durationMs || 0) - 120) {
          startMs = 0;
          sourceStartMs = Math.round(deficitMs);
        } else {
          skipped.push({ atMs: t0, slot, deficitMs, reason: 'OPENING_HEADROOM_DEFICIT_GT_180MS' });
          continue;
        }
      } else {
        startMs = 0;
      }
    }

    if (placed.length > 0 && startMs - placed[placed.length - 1].startMs < minGapMs) {
      skipped.push({ atMs: t0, slot, reason: 'COLLISION_WITHIN_MIN_GAP_MS' });
      continue;
    }

    const durMs = Math.min(Number(spec.trimMs || spec.durationMs || 800), Number(spec.durationMs || 800));
    const peakDbfs = Number.isFinite(spec.peakDbfs) ? spec.peakDbfs : -10;
    const gainDb = targetPeakDbfs - peakDbfs;
    const calibratedVolume = Number(Math.min(1.0, Math.max(0.12, Math.pow(10, gainDb / 20) * 0.55)).toFixed(2));

    placed.push({
      slot,
      assetRef: spec.assetRef || null,
      alignMode: modeName,
      atMs: t0,
      anchorMs: Math.round(anchorMs),
      sceneOffsetMs: Math.round(sceneOffsetMs),
      startMs: Math.round(startMs),
      endMs: Math.round(startMs + Math.max(300, durMs - sourceStartMs)),
      startUs: Math.round(startMs) * 1000,
      endUs: Math.round(startMs + Math.max(300, durMs - sourceStartMs)) * 1000,
      sourceStartUs: sourceStartMs * 1000,
      volume: calibratedVolume,
    });
  }

  return { ok: true, code: 'SFX_TRACK_PLANNED', placed, skipped };
}

/** 0ms big-title vs bottom-subtitle mutual exclusion deduction + single-line limit + free animation audit. */
function planSubtitleExclusion(bottomSubs, callouts, options = {}) {
  if (bottomSubs !== undefined && bottomSubs !== null && !Array.isArray(bottomSubs)) {
    const err = new Error('subtitles 必须为数组');
    err.code = 'INVALID_SUBTITLES_INPUT';
    throw err;
  }
  if (callouts !== undefined && callouts !== null && !Array.isArray(callouts)) {
    const err = new Error('callouts 必须为数组');
    err.code = 'INVALID_CALLOUTS_INPUT';
    throw err;
  }
  const opts = options && typeof options === 'object' && !Array.isArray(options) ? options : {};
  const guardMs = Number.isFinite(opts.guardMs) ? opts.guardMs : 70;
  const minFragMs = Number.isFinite(opts.minFragMs) ? opts.minFragMs : 300;
  const maxChars = Number.isFinite(opts.maxCharsPerLine) ? opts.maxCharsPerLine : 14;
  const safeCallouts = (callouts || []).filter((c) => c && typeof c === 'object' && !Array.isArray(c));
  const safeSubs = (bottomSubs || []).filter((s) => s && typeof s === 'object' && !Array.isArray(s));

  const windows = safeCallouts.map((c) => ({
    startMs: Math.max(0, Number(c.startMs) - guardMs),
    endMs: Number(c.endMs) + guardMs,
    inAnim: sanitizeAnimationKey(c.inAnimation, 'in'),
    outAnim: sanitizeAnimationKey(c.outAnimation, 'out'),
  }));

  const cleanedSubs = [];
  for (const sub of safeSubs) {
    let slices = [{ startMs: Number(sub.startMs), endMs: Number(sub.endMs) }];
    for (const w of windows) {
      const next = [];
      for (const s of slices) {
        if (s.endMs <= w.startMs || s.startMs >= w.endMs) {
          next.push(s);
        } else {
          if (s.startMs < w.startMs) next.push({ startMs: s.startMs, endMs: w.startMs });
          if (s.endMs > w.endMs) next.push({ startMs: w.endMs, endMs: s.endMs });
        }
      }
      slices = next;
    }
    const text = String(sub.text || '').replace(/[。！？，、,.!?]+$/g, '').trim();
    const validSlices = slices.filter((s) => s.endMs - s.startMs >= minFragMs);
    for (const s of validSlices) {
      cleanedSubs.push({
        text: text.length > maxChars ? text.slice(0, maxChars) : text,
        truncated: text.length > maxChars,
        startMs: Math.round(s.startMs),
        endMs: Math.round(s.endMs),
        startUs: Math.round(s.startMs) * 1000,
        endUs: Math.round(s.endMs) * 1000,
      });
    }
  }
  const replacedAnims = windows.filter((w) => w.inAnim.replaced || w.outAnim.replaced);
  return {
    ok: true,
    code: 'SUBTITLES_PLANNED',
    subtitles: cleanedSubs,
    calloutAnimationAudit: windows.map((w, idx) => ({ index: idx, in: w.inAnim, out: w.outAnim })),
    vipReplacedCount: replacedAnims.length,
  };
}

/** Deterministic explainer shot rebalancing: T = V + M with duration-aware scaling & motion_tier resolution. */
function planExplainerShots(params = {}, baseline = null) {
  const p = params && typeof params === 'object' && !Array.isArray(params) ? params : {};
  const rawBase = (baseline && typeof baseline === 'object' && !Array.isArray(baseline))
    ? baseline
    : (p.baseline && typeof p.baseline === 'object' && !Array.isArray(p.baseline) ? p.baseline : {});
  const baseDuration = Number.isFinite(Number(rawBase.duration)) && Number(rawBase.duration) > 0
    ? Number(rawBase.duration)
    : 60;
  const baseV = Number.isFinite(Number(rawBase.opening_video_count)) && Number(rawBase.opening_video_count) >= 0
    ? Math.round(Number(rawBase.opening_video_count))
    : 4;
  const baseM = Number.isFinite(Number(rawBase.trailing_image_count)) && Number(rawBase.trailing_image_count) >= 0
    ? Math.round(Number(rawBase.trailing_image_count))
    : 6;
  const baseTotal = Math.max(1, baseV + baseM);

  let totalDurationSec = baseDuration;
  if (p.target_duration !== undefined && p.target_duration !== null && p.target_duration !== '') {
    const parsedDur = Number(p.target_duration);
    if (!Number.isFinite(parsedDur) || parsedDur <= 0) {
      const err = new Error('target_duration 必须为有限正数（单位：秒）');
      err.code = 'INVALID_TARGET_DURATION';
      throw err;
    }
    totalDurationSec = parsedDur;
  }

  const tierRaw = String(p.motion_tier || '开头视频+后段图片（480p推荐混动）');
  const isAllStatic = /全静图|static/i.test(tierRaw);
  const isAllVideo = /全片动态|全视频|all_video/i.test(tierRaw);
  const explicitCounts = Boolean(p.explicit_counts);

  const parseOptNonNegInt = (val) => {
    if (val === undefined || val === null || val === '') return null;
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
  };
  const parsedV = parseOptNonNegInt(p.opening_video_count);
  const parsedM = parseOptNonNegInt(p.trailing_image_count);

  const scaleRatio = totalDurationSec / baseDuration;
  const scaledTotal = Math.max(1, Math.min(60, Math.round(baseTotal * scaleRatio)));
  const allocateHybrid = (total) => {
    if (baseV === 0) return { v: 0, m: total };
    if (baseM === 0) return { v: total, m: 0 };
    if (total <= 1) return { v: 1, m: 0 };
    const v = Math.max(1, Math.min(total - 1, Math.round(total * (baseV / baseTotal))));
    return { v, m: total - v };
  };

  let V;
  let M;
  let scalingMode = 'baseline';

  if (isAllStatic) {
    V = 0;
    if ((parsedM === null || parsedM === 0) && !explicitCounts) {
      M = scaledTotal;
      scalingMode = parsedM === 0 ? 'zero_zero_guard' : 'duration_scaled';
    } else if (parsedM === baseM && totalDurationSec !== baseDuration && !explicitCounts) {
      M = Math.max(1, Math.min(60, Math.round(baseM * scaleRatio)));
      scalingMode = 'duration_scaled';
    } else {
      M = Math.max(1, parsedM !== null ? parsedM : scaledTotal);
      scalingMode = 'explicit_override';
    }
  } else if (isAllVideo) {
    M = 0;
    const untouched = (parsedV === null && parsedM === null)
      || (parsedV === 0 && (parsedM === null || parsedM === 0))
      || (parsedV === baseV && (parsedM === null || parsedM === baseM || parsedM === 0));
    if (untouched && !explicitCounts) {
      V = scaledTotal;
      scalingMode = parsedV === 0 ? 'zero_zero_guard' : (totalDurationSec === baseDuration ? 'baseline' : 'duration_scaled');
    } else {
      const baseSum = (parsedV !== null ? parsedV : baseV) + (parsedM !== null ? parsedM : 0);
      V = Math.max(1, baseSum);
      scalingMode = 'explicit_override';
    }
  } else {
    const isZeroZeroCloud = parsedV === 0 && parsedM === 0 && !explicitCounts;
    const isNullPair = parsedV === null && parsedM === null;
    const isUntouchedBaseline = parsedV === baseV && parsedM === baseM && !explicitCounts;
    if (isZeroZeroCloud || isNullPair || isUntouchedBaseline) {
      const pair = allocateHybrid(scaledTotal);
      V = pair.v;
      M = pair.m;
      scalingMode = isZeroZeroCloud
        ? 'zero_zero_guard'
        : (totalDurationSec === baseDuration ? 'baseline' : 'duration_scaled');
    } else if (parsedV !== null && parsedM !== null) {
      V = parsedV;
      M = parsedM;
      scalingMode = 'explicit_override';
    } else if (parsedV !== null) {
      V = parsedV;
      M = Math.max(0, scaledTotal - V);
      scalingMode = 'partial_override';
    } else {
      V = baseV;
      M = parsedM;
      scalingMode = 'partial_override';
    }
  }

  const T = Math.max(1, V + M);
  const selectedIndices = Array.from({ length: V }, (_, i) => i);
  const segUs = Math.round((totalDurationSec * 1e6) / T);
  const plannedTimelines = Array.from({ length: T }, (_, i) => ({
    index: i,
    kind: i < V ? 'video_480p' : 'image_1k',
    start: i * segUs,
    end: i === T - 1 ? Math.round(totalDurationSec * 1e6) : (i + 1) * segUs,
  }));

  return {
    ok: true,
    code: 'EXPLAINER_SHOTS_PLANNED',
    motion_tier: tierRaw,
    target_duration: totalDurationSec,
    scaling_mode: scalingMode,
    total_shots: T,
    opening_video_count: V,
    trailing_image_count: M,
    ai_video_resolution: '480p',
    cloud_render_resolution: '1080p',
    selectedIndices,
    plannedTimelines,
  };
}

/**
 * Run 5 deterministic explainer scaling assertions inside a node:vm context.
 * Security boundary: Node `vm` is NOT a security sandbox — intended strictly for local
 * trusted self-test functions; NEVER pass untrusted or remote code strings into this helper.
 */
function validateExplainerScalingSandbox(codeOrFn, baseline = { duration: 60, opening_video_count: 4, trailing_image_count: 6 }) {
  const base = {
    duration: Number.isFinite(Number(baseline?.duration)) && Number(baseline.duration) > 0 ? Number(baseline.duration) : 60,
    opening_video_count: Number.isFinite(Number(baseline?.opening_video_count)) && Number(baseline.opening_video_count) >= 0
      ? Math.round(Number(baseline.opening_video_count)) : 4,
    trailing_image_count: Number.isFinite(Number(baseline?.trailing_image_count)) && Number(baseline.trailing_image_count) >= 0
      ? Math.round(Number(baseline.trailing_image_count)) : 6,
  };
  const baseTotal = Math.max(1, base.opening_video_count + base.trailing_image_count);

  const sandbox = vm.createContext({
    Math, Number, String, Boolean, Array, Object, JSON, RegExp, Error, TypeError, RangeError,
    isFinite, isNaN, parseInt, parseFloat,
  });

  let targetFn;
  if (typeof codeOrFn === 'function') {
    targetFn = vm.runInContext(`(${codeOrFn.toString()})`, sandbox, { timeout: 1000 });
  } else if (typeof codeOrFn === 'string' && codeOrFn.trim()) {
    const evaluated = vm.runInContext(codeOrFn, sandbox, { timeout: 1000 });
    if (typeof evaluated === 'function') {
      targetFn = evaluated;
    } else if (typeof sandbox.planExplainerShots === 'function') {
      targetFn = sandbox.planExplainerShots;
    } else if (typeof sandbox.main === 'function') {
      targetFn = (input) => sandbox.main({ params: input });
    }
  }
  if (typeof targetFn !== 'function') {
    const err = new Error('沙盒未找到可执行的分镜缩放函数（需传入函数或定义 planExplainerShots/main）');
    err.code = 'INVALID_SANDBOX_TARGET';
    throw err;
  }

  const invoke = (input) => {
    const out = targetFn(input, base);
    if (out && typeof out.then === 'function') {
      const err = new Error('沙盒断言仅支持同步确定性缩放函数');
      err.code = 'ASYNC_SANDBOX_UNSUPPORTED';
      throw err;
    }
    return out;
  };

  const overrideV = base.opening_video_count === 2 ? 3 : 2;
  const overrideM = base.trailing_image_count === 5 ? 4 : 5;
  const shortenDuration = Math.max(12, Math.round(base.duration / 2));
  const lengthenDuration = base.duration * 2;

  const specs = [
    {
      id: 'default_baseline',
      input: {
        target_duration: base.duration,
        opening_video_count: base.opening_video_count,
        trailing_image_count: base.trailing_image_count,
      },
      check: (r) => r && r.total_shots === baseTotal
        && r.opening_video_count === base.opening_video_count
        && r.trailing_image_count === base.trailing_image_count,
    },
    {
      id: 'scale_up_lengthen',
      input: {
        target_duration: lengthenDuration,
        opening_video_count: base.opening_video_count,
        trailing_image_count: base.trailing_image_count,
      },
      check: (r) => r && r.total_shots > baseTotal
        && r.opening_video_count >= base.opening_video_count
        && r.trailing_image_count >= base.trailing_image_count,
    },
    {
      id: 'scale_down_shorten',
      input: {
        target_duration: shortenDuration,
        opening_video_count: base.opening_video_count,
        trailing_image_count: base.trailing_image_count,
      },
      check: (r) => r && r.total_shots < baseTotal && r.total_shots >= 1,
    },
    {
      id: 'explicit_override',
      input: {
        target_duration: lengthenDuration,
        opening_video_count: overrideV,
        trailing_image_count: overrideM,
        explicit_counts: true,
      },
      check: (r) => r && r.opening_video_count === overrideV
        && r.trailing_image_count === overrideM
        && r.total_shots === overrideV + overrideM,
    },
    {
      id: 'zero_zero_cloud_guard',
      input: {
        target_duration: base.duration,
        opening_video_count: 0,
        trailing_image_count: 0,
      },
      check: (r) => r && r.total_shots >= baseTotal
        && r.opening_video_count > 0
        && r.trailing_image_count > 0,
    },
  ];

  const cases = specs.map((spec) => {
    try {
      const output = invoke(spec.input);
      const passed = Boolean(spec.check(output));
      return {
        id: spec.id,
        passed,
        total_shots: output?.total_shots ?? null,
        opening_video_count: output?.opening_video_count ?? null,
        trailing_image_count: output?.trailing_image_count ?? null,
      };
    } catch (error) {
      return { id: spec.id, passed: false, error: error?.message || 'sandbox execution error' };
    }
  });

  const passedCount = cases.filter((c) => c.passed).length;
  const ok = passedCount === cases.length;
  return {
    ok,
    code: ok ? 'EXPLAINER_SCALING_SANDBOX_PASSED' : 'EXPLAINER_SCALING_SANDBOX_FAILED',
    passedCount,
    totalCount: cases.length,
    baseline: base,
    cases,
  };
}

function selfTest() {
  // 1. Scale Y check & 1080p typography arithmetic converters
  assert.equal(scaleTransformY(-600, 1080, 720), -900);
  const center = transformTo1080pCenter(0, -860);
  assert.equal(center.x_ctr, 960);
  assert.equal(center.y_ctr, 970);
  assert.equal(calcLineSpacingJy(2), 0.12);
  assert.equal(calcLetterSpacingJy(1), 0.05);
  assert.equal(checkSubtitleWrapAndShrink({ singleLineHeight: 60, doubleLineHeight: 54, textWidthPx: 1400 }).ok, true);
  assert.equal(checkSubtitleWrapAndShrink({ singleLineHeight: 60, doubleLineHeight: 45, textWidthPx: 1650 }).ok, false);

  // 2. VIP animation auto-replacement (including 背景滑入) & VIP audio effects list
  const vipIn = sanitizeAnimationKey('向上弹入', 'in');
  assert.equal(vipIn.replaced, true);
  assert.equal(vipIn.key, '弹入');
  const vipBg = sanitizeAnimationKey('背景滑入', 'in');
  assert.equal(vipBg.replaced, true);
  assert.equal(vipBg.key, '向左滑动');
  const freeIn = sanitizeAnimationKey('随机飞入', 'in');
  assert.equal(freeIn.replaced, false);
  assert.equal(freeIn.verifiedFree, true);
  assert.ok(VIP_AUDIO_EFFECTS.includes('人声增强3'));
  assert.ok(AV_RHYTHM_TIERS.commentary_restrained && AV_RHYTHM_TIERS.craft_asmr && AV_RHYTHM_TIERS.dialogue_comedy);

  // 3. SFX deterministic formula + headroom guard + prototype-pollution & null-element tolerance
  const bank = {
    shock: { onsetMs: 80, peakMs: 159, durationMs: 2142, peakDbfs: -11.5, alignMode: 'impact_peak' },
    type: { onsetMs: 60, peakMs: 900, durationMs: 1850, peakDbfs: -8.0, alignMode: 'onset' },
    riser: { onsetMs: 20, peakMs: 1200, durationMs: 1500, peakDbfs: -9.0, alignMode: 'build_to_cut' },
  };
  const sfx = planSfxTrack(bank, [
    null,
    { atMs: 0, slot: 'riser' },
    { atMs: 1000, slot: 'toString' },
    { atMs: 2000, slot: 'shock' },
    { atMs: 5000, slot: 'type' },
  ]);
  assert.equal(sfx.skipped.length, 2);
  assert.equal(sfx.placed.length, 2);
  assert.equal(sfx.placed[0].startMs, 1866);
  assert.equal(sfx.placed[1].startMs, 4940);

  // 4. Subtitle mutual exclusion + null-element tolerance
  const subs = planSubtitleExclusion(
    [null, { text: '今天揭秘行业底层逻辑。', startMs: 0, endMs: 4000 }],
    [null, { startMs: 1000, endMs: 2500, inAnimation: '飞入', outAnimation: '渐隐' }],
  );
  assert.equal(subs.vipReplacedCount, 1);
  assert.equal(subs.subtitles.length, 2);
  assert.equal(subs.subtitles[0].endMs, 930);
  assert.equal(subs.subtitles[1].startMs, 2570);

  // 5. Explainer shot rebalancing backward-compat + invalid duration guard
  const hybrid = planExplainerShots({ target_duration: 60, motion_tier: '开头视频+后段图片（480p推荐混动）', opening_video_count: 3, trailing_image_count: 7 });
  assert.equal(hybrid.total_shots, 10);
  assert.deepEqual(hybrid.selectedIndices, [0, 1, 2]);
  const nullPair = planExplainerShots({ target_duration: 60, opening_video_count: null, trailing_image_count: null });
  assert.equal(nullPair.opening_video_count, 4);
  assert.equal(nullPair.total_shots, 10);
  const allStatic = planExplainerShots({ target_duration: 60, motion_tier: '全静图推拉（最省钱·0视频积分）', opening_video_count: 4, trailing_image_count: 8 });
  assert.equal(allStatic.opening_video_count, 0);
  assert.equal(allStatic.total_shots, 8);
  assert.throws(() => planExplainerShots({ target_duration: -10 }), { code: 'INVALID_TARGET_DURATION' });
  assert.throws(() => planExplainerShots({ target_duration: 0 }), { code: 'INVALID_TARGET_DURATION' });
  assert.throws(() => planExplainerShots({ target_duration: 'abc' }), { code: 'INVALID_TARGET_DURATION' });

  // 6. Isolated node:vm 5-case explainer scaling sandbox verification
  const sandboxReport = validateExplainerScalingSandbox(planExplainerShots);
  assert.equal(sandboxReport.ok, true, JSON.stringify(sandboxReport.cases));
  assert.equal(sandboxReport.passedCount, 5);

  return {
    ok: true,
    code: 'SCOREKIT_PUBLIC_SELF_TEST_PASSED',
    checked: 6,
    scalingSandbox: { passedCount: sandboxReport.passedCount, totalCount: sandboxReport.totalCount },
  };
}

function readJsonArg(filePath, label = 'JSON') {
  if (!filePath) {
    const err = new Error(`缺少必需的 ${label} 文件路径参数`);
    err.code = 'MISSING_FILE_ARG';
    throw err;
  }
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    const err = new Error(`文件不存在或不是普通文件：${filePath}`);
    err.code = 'FILE_NOT_FOUND';
    throw err;
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (parseErr) {
    const err = new Error(`JSON 解析失败（${filePath}）：${parseErr.message}`);
    err.code = 'INVALID_JSON';
    throw err;
  }
}

function run(argv) {
  if (!argv.length || ['--help', '-h'].includes(argv[0])) {
    return {
      ok: true,
      offline: true,
      commands: [
        'node scripts/scorekit-public.cjs --self-test',
        'node scripts/scorekit-public.cjs --whitelist',
        'node scripts/scorekit-public.cjs plan-sfx <input.json>',
        'node scripts/scorekit-public.cjs plan-subtitles <input.json>',
        'node scripts/scorekit-public.cjs plan-explainer-shots <input.json>',
      ],
      note: '纯 Node >= 18 离线确定性算分与轨道编排引擎，提供 1080p 坐标/行距换算、免费动画白名单自动替身、音效峰值前置与电平保护、双轨字幕互斥让位及解说时长智能缩放自测。',
    };
  }
  const cmd = argv[0];
  if (cmd === '--self-test') return selfTest();
  if (cmd === '--whitelist') {
    return {
      ok: true,
      FREE_TEXT_INTRO_ANIMS,
      FREE_TEXT_OUTRO_ANIMS,
      VIP_ANIM_REPLACEMENTS,
      VIP_AUDIO_EFFECTS,
      SAFE_ZONES,
      AV_RHYTHM_TIERS,
    };
  }
  if (cmd === 'plan-sfx') {
    const payload = readJsonArg(argv[1], 'sfx');
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      const err = new Error('sfx 输入 JSON 必须为对象');
      err.code = 'INVALID_JSON';
      throw err;
    }
    return planSfxTrack(payload.bank, payload.cues, payload.options);
  }
  if (cmd === 'plan-subtitles') {
    const payload = readJsonArg(argv[1], 'subtitles');
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      const err = new Error('subtitles 输入 JSON 必须为对象');
      err.code = 'INVALID_JSON';
      throw err;
    }
    return planSubtitleExclusion(payload.subtitles, payload.callouts, payload.options);
  }
  if (cmd === 'plan-explainer-shots') {
    const payload = readJsonArg(argv[1], 'explainer-shots');
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      const err = new Error('explainer-shots 输入 JSON 必须为对象');
      err.code = 'INVALID_JSON';
      throw err;
    }
    return planExplainerShots(payload, payload.baseline);
  }
  return { ok: false, code: 'INVALID_COMMAND', message: `未知子命令：${cmd}` };
}

if (require.main === module) {
  try {
    const res = run(process.argv.slice(2));
    console.log(JSON.stringify(res, null, 2));
    if (res.ok === false) process.exitCode = 1;
  } catch (err) {
    console.log(JSON.stringify({
      ok: false,
      code: typeof err?.code === 'string' ? err.code : 'SCOREKIT_ERROR',
      message: err?.message || '执行失败',
    }, null, 2));
    process.exitCode = 1;
  }
}

module.exports = {
  FREE_TEXT_INTRO_ANIMS,
  FREE_TEXT_OUTRO_ANIMS,
  VIP_ANIM_REPLACEMENTS,
  VIP_AUDIO_EFFECTS,
  AV_RHYTHM_TIERS,
  SAFE_ZONES,
  scaleTransformY,
  transformTo1080pCenter,
  calcLineSpacingJy,
  calcLetterSpacingJy,
  checkSubtitleWrapAndShrink,
  sanitizeAnimationKey,
  planSfxTrack,
  planSubtitleExclusion,
  planExplainerShots,
  validateExplainerScalingSandbox,
  selfTest,
  run,
};
