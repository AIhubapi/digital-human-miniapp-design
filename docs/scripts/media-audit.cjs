#!/usr/bin/env node
'use strict';

// Pure Node >= 18 Pre-Render & Media Audit Gate (Vytal Three-Stage Audiovisual Quality Controls).
// L0 (Node >= 18 only): captions drift + LCS diff, SFX levels, speech-budget, speech-kind, bvc2 guard, artifact_sha256.
// L1 (user-installed system ffmpeg/ffprobe via ./media-probe-l1.cjs subprocess only): physical probe, music_breaks, join slices.

const fs = require('node:fs');
const { detectMusicBreaksFromEnvelope, probeVideo } = require('./media-probe-l1.cjs');

const TRAD_TO_SIMP = new Map(Object.entries({
  這: '这', 為: '为', 國: '国', 學: '学', 時: '时', 說: '说', 們: '们', 會: '会', 來: '来', 對: '对',
  開: '开', 關: '关', 過: '过', 進: '进', 還: '还', 沒: '没', 個: '个', 經: '经', 問: '问', 題: '题',
  點: '点', 樣: '样', 現: '现', 見: '见', 視: '视', 頻: '频', 音: '音', 樂: '乐', 聲: '声', 畫: '画',
  體: '体', 實: '实', 際: '际', 業: '业', 產: '产', 網: '网', 電: '电', 機: '机', 動: '动', 運: '运',
  鏡: '镜', 頭: '头', 節: '节', 轉: '转', 變: '变', 話: '话', 語: '语', 讀: '读', 寫: '写', 買: '买',
  賣: '卖', 錢: '钱', 價: '价', 數: '数', 據: '据', 條: '条', 讓: '让', 給: '给', 幫: '帮', 該: '该',
  應: '应', 覺: '觉', 認: '认', 識: '识', 錯: '错', 誤: '误', 難: '难', 離: '离', 處: '处', 邊: '边',
  長: '长', 門: '门', 間: '间', 聽: '听', 誰: '谁', 麼: '么', 裡: '里', 總: '总', 結: '结', 構: '构',
  設: '设', 計: '计', 備: '备', 傳: '传', 統: '统', 續: '续', 單: '单', 雙: '双', 層: '层', 級: '级',
  標: '标', 準: '准', 驗: '验', 證: '证', 鎖: '锁', 錄: '录', 檔: '档', 選: '选', 擇: '择', 換: '换',
}));

function foldText(raw) {
  let out = '';
  for (const ch of String(raw || '')) out += TRAD_TO_SIMP.get(ch) || ch;
  return out.toLowerCase().replace(/[^\u4e00-\u9fffa-z0-9]+/g, '');
}

function tokenizeFolded(raw) {
  return foldText(raw).match(/[\u4e00-\u9fff]|[a-z0-9]+/g) || [];
}

function buildRepeatBudget(tokens) {
  const budget = new Map();
  let i = 0;
  while (i < tokens.length) {
    let matchedLen = 0;
    for (let len = 1; len <= 4; len += 1) {
      if (i + len * 2 <= tokens.length) {
        let same = true;
        for (let k = 0; k < len; k += 1) {
          if (tokens[i + k] !== tokens[i + len + k]) { same = false; break; }
        }
        if (same) { matchedLen = len; break; }
      }
    }
    if (matchedLen > 0) {
      const phrase = tokens.slice(i, i + matchedLen).join('');
      budget.set(phrase, (budget.get(phrase) || 0) + 1);
      i += matchedLen;
    } else {
      i += 1;
    }
  }
  return budget;
}

/** Symmetric stutter/repeat detector: preserves legitimate script reduplication (e.g. 妈妈/看看/一步一步). */
function stripStutterRepeats(tokens, expectedTokens = null) {
  const budget = Array.isArray(expectedTokens) ? buildRepeatBudget(expectedTokens) : new Map();
  const out = [];
  const stutters = [];
  let i = 0;
  while (i < tokens.length) {
    let matchedLen = 0;
    for (let len = 1; len <= 4; len += 1) {
      if (i + len * 2 <= tokens.length) {
        let same = true;
        for (let k = 0; k < len; k += 1) {
          if (tokens[i + k] !== tokens[i + len + k]) { same = false; break; }
        }
        if (same) { matchedLen = len; break; }
      }
    }
    if (matchedLen > 0) {
      const phrase = tokens.slice(i, i + matchedLen).join('');
      const allowed = budget.get(phrase) || 0;
      if (allowed > 0) {
        budget.set(phrase, allowed - 1);
        for (let k = 0; k < matchedLen; k += 1) out.push(tokens[i + k]);
        i += matchedLen;
      } else {
        stutters.push({ index: i, phrase });
        i += matchedLen;
      }
    } else {
      out.push(tokens[i]);
      i += 1;
    }
  }
  return { tokens: out, stutters };
}

function lcsDiffTokens(expectedTokens, actualTokens) {
  const n = expectedTokens.length;
  const m = actualTokens.length;
  if (n * m > 400000) {
    return { skipped: true, expectedCount: n, actualCount: m, missing: [], extra: [], matchRatio: m && n ? Number((Math.min(n, m) / Math.max(n, m)).toFixed(3)) : 1 };
  }
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      dp[i][j] = expectedTokens[i] === actualTokens[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const missing = []; const extra = [];
  let i = 0; let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && expectedTokens[i] === actualTokens[j]) { i += 1; j += 1; }
    else if (i < n && (j === m || dp[i + 1][j] >= dp[i][j + 1])) { missing.push(expectedTokens[i]); i += 1; }
    else { extra.push(actualTokens[j]); j += 1; }
  }
  const lcsLen = dp[0][0];
  return { skipped: false, lcsLength: lcsLen, expectedCount: n, actualCount: m, matchRatio: n > 0 ? Number((lcsLen / n).toFixed(3)) : 1, missing: missing.slice(0, 40), extra: extra.slice(0, 40) };
}

/** Resolve unified time scale for a whole timestamp list so early microsecond cues (e.g. 70000us) never mis-scale. */
function resolveTimeScale(items, explicitUnit) {
  if (explicitUnit === 'us') return 1e-6;
  if (explicitUnit === 'ms') return 1e-3;
  if (explicitUnit === 's') return 1;
  let maxVal = 0;
  for (const item of items || []) {
    for (const raw of [item?.start, item?.end]) {
      const n = Number(raw);
      if (Number.isFinite(n) && n > maxVal) maxVal = n;
    }
  }
  return maxVal > 100000 ? 1e-6 : 1;
}

function toSecScaled(val, scale) {
  const n = Number(val);
  return Number.isFinite(n) ? n * scale : 0;
}

/** Vytal Caption Audit Gate: caption order/overlap/duration + continuous 3-line clock drift + symmetric stutter-strip LCS diff. */
function checkCaptions(captionsInput, asrInput, scriptText = '', options = {}) {
  const captions = Array.isArray(captionsInput) ? captionsInput : (captionsInput?.captions || []);
  const asrWords = Array.isArray(asrInput) ? asrInput : (asrInput?.words || asrInput?.segments || []);
  const capUnit = options.unit || (!Array.isArray(captionsInput) ? captionsInput?.unit : undefined);
  const asrUnit = options.unit || (!Array.isArray(asrInput) ? asrInput?.unit : undefined);
  const capScale = resolveTimeScale(captions, capUnit);
  const asrScale = resolveTimeScale(asrWords, asrUnit);
  const errors = []; const warnings = [];
  const DRIFT_SECONDS = 0.5; const DRIFT_RUN = 3;

  const normCaps = captions.map((c, idx) => ({
    idx,
    text: String(c.text || c.content || ''),
    start: toSecScaled(c.start, capScale),
    end: toSecScaled(c.end, capScale),
    box: String(c.box || c.track || 'main'),
    minAnimSec: (Number(c.in_animation_duration || 0) + Number(c.out_animation_duration || 0)) / 1e6,
  }));

  const lastByBox = new Map();
  for (const cap of normCaps) {
    if (cap.end <= cap.start) errors.push({ code: 'CAPTION_NON_POSITIVE_DURATION', index: cap.idx, message: `第 ${cap.idx + 1} 条字幕起止时间无效` });
    if (cap.minAnimSec > 0 && cap.end - cap.start < cap.minAnimSec) warnings.push({ code: 'CAPTION_SHORTER_THAN_ANIM', index: cap.idx, message: `第 ${cap.idx + 1} 条字幕时长短于入退场动画之和` });
    const prev = lastByBox.get(cap.box);
    if (prev && cap.start < prev.start) errors.push({ code: 'CAPTION_OUT_OF_ORDER', index: cap.idx, message: `同框「${cap.box}」第 ${cap.idx + 1} 条字幕时间逆序` });
    else if (prev && cap.start < prev.end - 0.005) errors.push({ code: 'CAPTION_OVERLAP', index: cap.idx, message: `同框「${cap.box}」第 ${prev.idx + 1} 与 ${cap.idx + 1} 条字幕重叠` });
    lastByBox.set(cap.box, cap);
  }

  let driftRun = 0; let maxDriftRun = 0; const driftedLines = [];
  if (asrWords.length > 0) {
    const normWords = asrWords.map((w) => ({ text: foldText(w.word || w.text || w.content || ''), start: toSecScaled(w.start, asrScale), end: toSecScaled(w.end, asrScale) })).filter((w) => w.text);
    let cursor = 0;
    for (const cap of normCaps) {
      const capFold = foldText(cap.text);
      if (!capFold) continue;
      let bestDelta = Infinity;
      for (let k = Math.max(0, cursor - 2); k < Math.min(normWords.length, cursor + 24); k += 1) {
        const w = normWords[k];
        if (capFold.includes(w.text) || w.text.includes(capFold.slice(0, 2))) {
          const delta = Math.abs(cap.start - w.start);
          if (delta < bestDelta) { bestDelta = delta; cursor = k; }
        }
      }
      if (bestDelta > DRIFT_SECONDS) {
        driftRun += 1; maxDriftRun = Math.max(maxDriftRun, driftRun);
        driftedLines.push({ index: cap.idx, start: cap.start, deltaSec: Number.isFinite(bestDelta) ? Number(bestDelta.toFixed(3)) : null });
        warnings.push({ code: 'CAPTION_LINE_DRIFT', index: cap.idx, message: `第 ${cap.idx + 1} 条字幕偏离实测语音 > ${DRIFT_SECONDS}s` });
      } else { driftRun = 0; }
    }
    if (maxDriftRun >= DRIFT_RUN) {
      errors.push({ code: 'CAPTION_CLOCK_DRIFT_RUN_3', maxDriftRun, message: `检测到连续 ${maxDriftRun} 条字幕偏离实测语音 > ${DRIFT_SECONDS}s（整体时钟错位），必须校准时间轴` });
    }
  }

  let lcs = null; let stutters = [];
  const actualFull = asrWords.map((w) => w.word || w.text || w.content || '').join('');
  if (scriptText && actualFull) {
    const expTokens = tokenizeFolded(scriptText);
    const stripped = stripStutterRepeats(tokenizeFolded(actualFull), expTokens);
    stutters = stripped.stutters;
    if (stutters.length > 0) {
      errors.push({ code: 'SPEECH_STUTTER_OR_REPEAT', count: stutters.length, samples: stutters.slice(0, 5), message: `检测到 ${stutters.length} 处跨镜/结巴重复词（例：${stutters[0].phrase}）` });
    }
    lcs = lcsDiffTokens(expTokens, stripped.tokens);
    if (!lcs.skipped && lcs.matchRatio < 0.88) {
      errors.push({ code: 'SPEECH_LCS_MISMATCH', matchRatio: lcs.matchRatio, missingSample: lcs.missing.slice(0, 10).join(''), extraSample: lcs.extra.slice(0, 10).join(''), message: `全轨台词 LCS 匹配率仅 ${(lcs.matchRatio * 100).toFixed(1)}%（阈值 >= 88%），疑似漏句或剪辑截断` });
    }
  }

  return { ok: errors.length === 0, code: 'CAPTION_AUDIT', passed: errors.length === 0, errors, warnings, stats: { captionCount: normCaps.length, asrWordCount: asrWords.length, maxDriftRun, stutterCount: stutters.length }, driftedLines, lcs };
}

/** Vytal SFX Levels & Timing Gate. */
function checkSfxLevels(payload) {
  const voiceDb = Number.isFinite(payload?.voice_rms_dbfs) ? payload.voice_rms_dbfs : -16;
  const duckDb = Number.isFinite(payload?.sfx_duck_db) ? payload.sfx_duck_db : 6;
  const cues = Array.isArray(payload) ? payload : (payload?.cues || payload?.sfx || []);
  const errors = []; const warnings = [];
  const sorted = [...cues].sort((a, b) => Number(a.at_s ?? a.start_s ?? 0) - Number(b.at_s ?? b.start_s ?? 0));

  for (let i = 0; i < sorted.length; i += 1) {
    const c = sorted[i];
    const t = Number(c.at_s ?? c.start_s ?? 0);
    const rawDb = Number(c.peak_dbfs ?? c.rms_dbfs ?? -24);
    const overSpeech = Boolean(c.over_speech ?? c.overSpeech);
    const effectiveDb = overSpeech ? rawDb - duckDb : rawDb;
    if (overSpeech) {
      const margin = voiceDb - effectiveDb;
      if (margin < 3) errors.push({ code: 'SFX_COVERS_VOICE', index: i, at_s: t, margin_db: Number(margin.toFixed(1)), message: `${t.toFixed(2)}s 音效压盖人声（余量 ${margin.toFixed(1)}dB < 3dB）` });
      else if (margin < 10) warnings.push({ code: 'SFX_COMPETES_VOICE', index: i, at_s: t, margin_db: Number(margin.toFixed(1)), message: `${t.toFixed(2)}s 音效距人声仅 ${margin.toFixed(1)}dB（建议 >= 10dB）` });
    } else if (effectiveDb > voiceDb + 3) {
      warnings.push({ code: 'SFX_JUMPS_ABOVE_VOICE', index: i, at_s: t, message: `${t.toFixed(2)}s 非说话段音效高出人声 > 3dB，易突兀跳出` });
    }
    if (i > 0 && (t - Number(sorted[i - 1].at_s ?? sorted[i - 1].start_s ?? 0)) * 1000 < 50) {
      warnings.push({ code: 'SFX_GAP_LT_50MS', index: i, at_s: t, message: `${t.toFixed(2)}s 音效距上一条不足 50ms，易撞音` });
    }
    if (Number.isFinite(c.visual_at_s) && Number.isFinite(c.sync_at_s) && c.sync_at_s < c.visual_at_s) {
      warnings.push({ code: 'SFX_EARLY_BEFORE_VISUAL', index: i, at_s: t, message: `${t.toFixed(2)}s 音效同步点早于画面变化（违反光先于声 LAG_FRAMES=1 原则）` });
    }
  }

  let maxWindowCount = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    const t0 = Number(sorted[i].at_s ?? sorted[i].start_s ?? 0);
    let count = 0;
    for (let j = i; j < sorted.length && Number(sorted[j].at_s ?? sorted[j].start_s ?? 0) - t0 <= 10.0; j += 1) count += 1;
    maxWindowCount = Math.max(maxWindowCount, count);
  }
  if (maxWindowCount > 10) warnings.push({ code: 'SFX_CLUTTER_10S', maxWindowCount, message: `10 秒窗口内堆叠 ${maxWindowCount} 条音效（上限 10 条），需降密留白` });
  return { ok: errors.length === 0, code: 'SFX_LEVELS_AUDIT', passed: errors.length === 0, errors, warnings, maxWindowCount };
}

/** Vytal Speech Budget Gate: Chinese 5 chars/s speech budget + One Take Per Run merge suggestions. */
function checkSpeechBudget(payload) {
  const segments = Array.isArray(payload) ? payload : (payload?.segments || []);
  const defaultPace = Number(payload?.pace_chars_per_sec) || 5.0;
  const errors = []; const warnings = []; const mergeSuggestions = []; const items = [];

  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    const text = String(seg.text || seg.dialogue || '');
    const cjk = (text.match(/[\u4e00-\u9fff]/g) || []).length;
    const words = (text.match(/[a-zA-Z0-9]+/g) || []).length;
    const effectiveUnits = cjk + words * 1.4;
    const pace = Number(seg.pace) || defaultPace;
    const allocated = Number(seg.allocated_s ?? seg.seconds ?? seg.duration_s ?? 0);
    const needs = Number((effectiveUnits / pace + 0.4).toFixed(2));
    const most = Number(Math.max(5.0, needs + Math.max(1.0, needs * 0.15)).toFixed(2));
    const overAllocated = effectiveUnits > 0 && (allocated > most || (effectiveUnits <= 6 && allocated >= 4));
    if (overAllocated) {
      errors.push({ code: 'SHORT_SPEECH_OVERALLOCATED_SECONDS', index: i, id: seg.id || `seg_${i + 1}`, needs_s: needs, most_s: most, allocated_s: allocated, message: `片段 ${seg.id || i + 1} 台词仅需约 ${needs}s（上限 ${most}s），却分配 ${allocated}s，视频模型会用静音停顿或怪叫填满多余秒数` });
    }
    items.push({ id: seg.id || `seg_${i + 1}`, chars: cjk, needs_s: needs, most_s: most, allocated_s: allocated, ok: !overAllocated });

    if (i > 0) {
      const prev = segments[i - 1];
      const sameSpeaker = prev.speaker && seg.speaker && prev.speaker === seg.speaker;
      const sameSitting = prev.sitting && seg.sitting && prev.sitting === seg.sitting;
      const pause = Number(seg.pause_before_s ?? (Number.isFinite(seg.start_s) && Number.isFinite(prev.end_s) ? seg.start_s - prev.end_s : 99));
      if (sameSpeaker && sameSitting && pause <= 1.0) {
        mergeSuggestions.push({ from: prev.id || `seg_${i}`, to: seg.id || `seg_${i + 1}`, speaker: seg.speaker, sitting: seg.sitting, pause_s: Number(pause.toFixed(2)), suggestion: '同角色同场戏且停顿 <= 1.0s，建议合并为单条 One Take 请求，消除跨镜光影音色跳变并省去头尾取整秒数' });
      }
    }
  }
  return { ok: errors.length === 0, code: 'SPEECH_BUDGET_AUDIT', passed: errors.length === 0, errors, warnings, items, mergeSuggestions };
}

/** Vytal Speech-Kind Gate: speech-kind classifier (none / fragments / sung_suspect / speech). */
function classifySpeechKind(payload, durationOpt, options = {}) {
  const segments = Array.isArray(payload) ? payload : (payload?.segments || payload?.words || []);
  const segUnit = options.unit || (!Array.isArray(payload) ? payload?.unit : undefined);
  const segScale = resolveTimeScale(segments, segUnit);
  const rawDur = Number(durationOpt || payload?.duration_s || 0);
  const durationSec = rawDur > 0
    ? (rawDur > 100000 && segScale === 1e-6 ? rawDur * segScale : rawDur)
    : segments.reduce((mx, s) => Math.max(mx, toSecScaled(s.end, segScale)), 0);
  if (!segments.length || durationSec <= 0) {
    return { ok: true, code: 'SPEECH_KIND', speech_kind: 'none', speech_share: 0, avg_syllables: 0, should_treat_as_voiceover: false };
  }
  let speechDur = 0; let totalSyllables = 0;
  for (const s of segments) {
    const start = toSecScaled(s.start, segScale); const end = toSecScaled(s.end, segScale);
    if (end > start) speechDur += end - start;
    const txt = String(s.text || s.word || s.content || '');
    totalSyllables += (txt.match(/[\u4e00-\u9fff]/g) || []).length + (txt.match(/[a-zA-Z0-9]+/g) || []).length;
  }
  const share = Number((speechDur / durationSec).toFixed(3));
  const avgSyl = Number((totalSyllables / segments.length).toFixed(2));
  let kind = 'speech';
  if (totalSyllables === 0 || share < 0.02) kind = 'none';
  else if (share < 0.15 && avgSyl <= 4) kind = 'fragments';
  else if (share < 0.4 && totalSyllables <= 12) kind = 'sung_suspect';

  return {
    ok: true,
    code: 'SPEECH_KIND',
    speech_kind: kind,
    speech_share: share,
    avg_syllables: avgSyl,
    total_syllables: totalSyllables,
    should_treat_as_voiceover: kind === 'speech',
    guidance: kind === 'speech' ? '检测到连续有效口播语音，可按旁白/对白驱动分镜与字幕。'
      : kind === 'sung_suspect' ? '疑似带歌词背景音乐（sung_suspect）：严禁误当作口播旁白复刻，请先看中帧确认是否有人开口说话！'
        : kind === 'fragments' ? '仅检测到零碎语气词/极短片段（fragments）：不应自动生成整片口播旁白。'
          : '无有效语音（none），按纯视觉节拍/配乐编排。',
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
      offline: true,
      commands: [
        'check-captions <captions.json> --asr <asr.json> [--script <script.txt>] [--unit us|ms|s]',
        'check-sfx-levels <sfx-events.json>',
        'speech-budget <segments.json>',
        'speech-kind <asr.json> [--duration <sec>] [--unit us|ms|s]',
        'probe-video <video.mp4> [--mode opening|clip|full|dialogue] [--has-speech] [--allow-static] [--cuts <cuts.json>] [--out-dir <dir>]',
      ],
      note: '纯 Node >= 18 四合一出片声画门禁与节奏分析（L0 零依赖全离线 + L1 系统 ffmpeg 渐进物理体检）。',
    };
  }
  const cmd = argv[0];
  const flagVal = (name) => { const idx = argv.indexOf(name); return idx >= 0 ? argv[idx + 1] : undefined; };
  const unit = flagVal('--unit');
  if (cmd === 'check-captions') {
    const scriptPath = flagVal('--script');
    if (scriptPath && (!fs.existsSync(scriptPath) || !fs.statSync(scriptPath).isFile())) {
      return { ok: false, code: 'FILE_NOT_FOUND', message: `脚本文件不存在：${scriptPath}` };
    }
    return checkCaptions(readJsonArg(argv[1], 'captions'), flagVal('--asr') ? readJsonArg(flagVal('--asr'), 'asr') : [], scriptPath ? fs.readFileSync(scriptPath, 'utf8') : '', { unit });
  }
  if (cmd === 'check-sfx-levels') return checkSfxLevels(readJsonArg(argv[1], 'sfx'));
  if (cmd === 'speech-budget') return checkSpeechBudget(readJsonArg(argv[1], 'segments'));
  if (cmd === 'speech-kind') return classifySpeechKind(readJsonArg(argv[1], 'asr'), flagVal('--duration'), { unit });
  if (cmd === 'probe-video') {
    if (!argv[1]) return { ok: false, code: 'MISSING_FILE_ARG', message: '缺少必需的视频文件路径参数' };
    const cutsFile = flagVal('--cuts');
    return probeVideo(argv[1], {
      mode: flagVal('--mode') || 'opening',
      hasSpeech: argv.includes('--has-speech'),
      allowStatic: argv.includes('--allow-static'),
      cuts: cutsFile ? readJsonArg(cutsFile, 'cuts') : [],
      outDir: flagVal('--out-dir'),
    });
  }
  return { ok: false, code: 'INVALID_COMMAND', message: `未知子命令：${cmd}` };
}

if (require.main === module) {
  try {
    const res = run(process.argv.slice(2));
    console.log(JSON.stringify(res, null, 2));
    if (res.ok === false || res.verdict === 'FAIL') process.exitCode = 1;
  } catch (err) {
    console.log(JSON.stringify({ ok: false, code: typeof err?.code === 'string' ? err.code : 'MEDIA_AUDIT_ERROR', message: err?.message || '执行失败' }, null, 2));
    process.exitCode = 1;
  }
}

module.exports = { foldText, resolveTimeScale, stripStutterRepeats, lcsDiffTokens, checkCaptions, checkSfxLevels, checkSpeechBudget, classifySpeechKind, detectMusicBreaksFromEnvelope, probeVideo, run };
