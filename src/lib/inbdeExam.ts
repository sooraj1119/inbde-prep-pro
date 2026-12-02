import type { Question } from './types';

export type InbdeExamMode = 'full' | 'day1' | 'day2' | 'section';

export interface InbdeSectionBlueprint {
  sectionNumber: 1 | 2 | 3 | 4 | 5 | 6;
  day: 1 | 2;
  title: string;
  shortTitle: string;
  itemType: 'standalone' | 'case';
  questionCount: number;
  durationSeconds: number;
  breakAfterSeconds: number;
  breakLabel: string;
  isDayTransitionAfter: boolean;
}

export interface InbdeSectionRange {
  blueprint: InbdeSectionBlueprint;
  start: number;
  end: number; // exclusive
}

export interface InbdeExamModeOption {
  mode: InbdeExamMode;
  title: string;
  subtitle: string;
  totalQuestions: number;
  sectionsLabel: string;
  badge?: string;
}

export const SECTION_DURATION_SECONDS = 105 * 60; // 105 minutes per JCNDE section
export const SHORT_BREAK_SECONDS = 15 * 60;       // 15-minute optional scheduled break
export const LUNCH_BREAK_SECONDS = 30 * 60;       // 30-minute optional lunch break
export const INBDE_PASSING_SCALED_SCORE = 75;

export const INBDE_FULL_BLUEPRINT: InbdeSectionBlueprint[] = [
  {
    sectionNumber: 1,
    day: 1,
    title: 'Day 1 • Section 1: Standalone Items',
    shortTitle: 'Day 1 • Sec 1',
    itemType: 'standalone',
    questionCount: 100,
    durationSeconds: SECTION_DURATION_SECONDS,
    breakAfterSeconds: SHORT_BREAK_SECONDS,
    breakLabel: 'Optional 15-Minute Scheduled Break',
    isDayTransitionAfter: false,
  },
  {
    sectionNumber: 2,
    day: 1,
    title: 'Day 1 • Section 2: Standalone Items',
    shortTitle: 'Day 1 • Sec 2',
    itemType: 'standalone',
    questionCount: 100,
    durationSeconds: SECTION_DURATION_SECONDS,
    breakAfterSeconds: LUNCH_BREAK_SECONDS,
    breakLabel: 'Optional 30-Minute Lunch Break',
    isDayTransitionAfter: false,
  },
  {
    sectionNumber: 3,
    day: 1,
    title: 'Day 1 • Section 3: Standalone Items',
    shortTitle: 'Day 1 • Sec 3',
    itemType: 'standalone',
    questionCount: 100,
    durationSeconds: SECTION_DURATION_SECONDS,
    breakAfterSeconds: SHORT_BREAK_SECONDS,
    breakLabel: 'Optional 15-Minute Scheduled Break',
    isDayTransitionAfter: false,
  },
  {
    sectionNumber: 4,
    day: 1,
    title: 'Day 1 • Section 4: Case-Based Items',
    shortTitle: 'Day 1 • Sec 4 (Cases)',
    itemType: 'case',
    questionCount: 60,
    durationSeconds: SECTION_DURATION_SECONDS,
    breakAfterSeconds: 0,
    breakLabel: 'Day 1 Complete — Proceed to Day 2',
    isDayTransitionAfter: true,
  },
  {
    sectionNumber: 5,
    day: 2,
    title: 'Day 2 • Section 5: Case-Based Items',
    shortTitle: 'Day 2 • Sec 5 (Cases)',
    itemType: 'case',
    questionCount: 70,
    durationSeconds: SECTION_DURATION_SECONDS,
    breakAfterSeconds: SHORT_BREAK_SECONDS,
    breakLabel: 'Optional 15-Minute Scheduled Break',
    isDayTransitionAfter: false,
  },
  {
    sectionNumber: 6,
    day: 2,
    title: 'Day 2 • Section 6: Case-Based Items',
    shortTitle: 'Day 2 • Sec 6 (Cases)',
    itemType: 'case',
    questionCount: 70,
    durationSeconds: SECTION_DURATION_SECONDS,
    breakAfterSeconds: 0,
    breakLabel: '',
    isDayTransitionAfter: false,
  },
];

export const INBDE_EXAM_MODES: InbdeExamModeOption[] = [
  {
    mode: 'full',
    title: 'Full 2-Day INBDE Simulation',
    subtitle: 'Day 1 (100/100/100/60) + Day 2 (70/70) with 105-min sections & scheduled breaks',
    totalQuestions: 500,
    sectionsLabel: '6 Sections × 105 min',
    badge: 'JCNDE Standard',
  },
  {
    mode: 'day1',
    title: 'Day 1 Simulation',
    subtitle: 'Sections 1–3 standalone (100 Qs each) + Section 4 case-based (60 Qs)',
    totalQuestions: 360,
    sectionsLabel: '4 Sections × 105 min',
  },
  {
    mode: 'day2',
    title: 'Day 2 Simulation',
    subtitle: 'Sections 5–6 clinical patient case-based blocks with 15-min break',
    totalQuestions: 140,
    sectionsLabel: '2 Sections × 105 min',
  },
  {
    mode: 'section',
    title: 'Single Section Benchmark',
    subtitle: '100 proportionally sampled items in one strict 105-minute Prometric block',
    totalQuestions: 100,
    sectionsLabel: '1 Section × 105 min',
  },
];

export function getSectionsForMode(mode: InbdeExamMode): InbdeSectionBlueprint[] {
  switch (mode) {
    case 'full':
      return INBDE_FULL_BLUEPRINT.map(s => ({ ...s }));
    case 'day1':
      return INBDE_FULL_BLUEPRINT.slice(0, 4).map((s, idx, arr) =>
        idx === arr.length - 1
          ? { ...s, breakAfterSeconds: 0, breakLabel: '', isDayTransitionAfter: false }
          : { ...s }
      );
    case 'day2':
      return INBDE_FULL_BLUEPRINT.slice(4, 6).map(s => ({ ...s }));
    case 'section':
      return [{
        ...INBDE_FULL_BLUEPRINT[0],
        title: 'INBDE Section 1 Benchmark',
        shortTitle: 'Sec 1 Benchmark',
        breakAfterSeconds: 0,
        breakLabel: '',
        isDayTransitionAfter: false,
      }];
  }
}

const CLINICAL_CASE_PATTERN = /\b(\d{1,2}-year-old|patient|presents|chief complaint|radiograph|blood pressure|BP\b|pulse|medical history|allergic to|vital signs|extraoral|intraoral)\b/i;

export function isClinicalCaseQuestion(questionText: string): boolean {
  return CLINICAL_CASE_PATTERN.test(questionText);
}

function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Allocates `targetTotal` questions across topics proportionally to each topic's
 * available count using Largest Remainder (Hamilton) apportionment, capped by availability.
 */
export function allocateProportionalCounts(
  topicPools: { topicId: string; available: number }[],
  targetTotal: number
): Record<string, number> {
  const result: Record<string, number> = {};
  const totalAvailable = topicPools.reduce((sum, p) => sum + p.available, 0);
  const effectiveTarget = Math.min(targetTotal, totalAvailable);

  if (effectiveTarget <= 0 || totalAvailable <= 0) {
    topicPools.forEach(p => { result[p.topicId] = 0; });
    return result;
  }

  const shares = topicPools.map(p => {
    const exact = (p.available / totalAvailable) * effectiveTarget;
    const base = Math.min(p.available, Math.floor(exact));
    return {
      topicId: p.topicId,
      available: p.available,
      assigned: base,
      remainder: exact - base,
    };
  });

  const assignedSum = shares.reduce((sum, s) => sum + s.assigned, 0);
  let remaining = effectiveTarget - assignedSum;

  // Distribute remaining slots by largest remainder while respecting availability caps
  while (remaining > 0) {
    const candidates = shares
      .filter(s => s.assigned < s.available)
      .sort((a, b) => b.remainder - a.remainder);
    if (candidates.length === 0) break;
    candidates[0].assigned += 1;
    candidates[0].remainder = -1;
    remaining -= 1;
  }

  shares.forEach(s => { result[s.topicId] = s.assigned; });
  return result;
}

export interface BuiltInbdeExam {
  mode: InbdeExamMode;
  questions: Question[];
  sections: InbdeSectionRange[];
}

/**
 * Builds a complete, duplicate-free INBDE simulated exam partitioned into standard
 * JCNDE sections with proportional subject sampling and item-type prioritization.
 */
export function buildInbdeSimulatedExam(
  allQuestions: Question[],
  mode: InbdeExamMode,
  allowedTopicIds?: string[]
): BuiltInbdeExam {
  const blueprints = getSectionsForMode(mode);
  const allowedSet = allowedTopicIds ? new Set(allowedTopicIds) : null;

  // Group available questions per topic into standalone and clinical-case buckets
  const buckets = new Map<string, { standalone: Question[]; clinical: Question[] }>();
  for (const q of allQuestions) {
    const tId = q.topicId || 'general';
    if (allowedSet && !allowedSet.has(tId)) continue;
    let bucket = buckets.get(tId);
    if (!bucket) {
      bucket = { standalone: [], clinical: [] };
      buckets.set(tId, bucket);
    }
    if (isClinicalCaseQuestion(q.question || '')) {
      bucket.clinical.push(q);
    } else {
      bucket.standalone.push(q);
    }
  }

  for (const bucket of buckets.values()) {
    shuffleInPlace(bucket.standalone);
    shuffleInPlace(bucket.clinical);
  }

  const questions: Question[] = [];
  const sections: InbdeSectionRange[] = [];

  for (const bp of blueprints) {
    const start = questions.length;
    const topicPools = Array.from(buckets.entries()).map(([topicId, b]) => ({
      topicId,
      available: b.standalone.length + b.clinical.length,
    }));

    const allocation = allocateProportionalCounts(topicPools, bp.questionCount);
    const sectionItems: Question[] = [];

    for (const [topicId, count] of Object.entries(allocation)) {
      if (count <= 0) continue;
      const bucket = buckets.get(topicId);
      if (!bucket) continue;

      const primary = bp.itemType === 'case' ? bucket.clinical : bucket.standalone;
      const secondary = bp.itemType === 'case' ? bucket.standalone : bucket.clinical;

      const takePrimary = primary.splice(0, Math.min(count, primary.length));
      sectionItems.push(...takePrimary);

      const shortfall = count - takePrimary.length;
      if (shortfall > 0 && secondary.length > 0) {
        const takeSecondary = secondary.splice(0, Math.min(shortfall, secondary.length));
        sectionItems.push(...takeSecondary);
      }
    }

    shuffleInPlace(sectionItems);
    questions.push(...sectionItems);
    sections.push({
      blueprint: bp,
      start,
      end: questions.length,
    });
  }

  return { mode, questions, sections };
}

/**
 * Estimates a JCNDE-style scaled score (50-99, passing standard 75) from raw percent.
 * Anchored at 70% raw -> 75 scaled for practice benchmarking.
 */
export function estimateInbdeScaledScore(correct: number, total: number): number {
  if (total <= 0) return 50;
  const rawPct = Math.max(0, Math.min(100, (correct / total) * 100));
  if (rawPct <= 70) {
    return Math.round(50 + (rawPct / 70) * 25);
  }
  return Math.round(75 + ((rawPct - 70) / 30) * 24);
}

export interface InbdeSectionResult {
  sectionNumber: number;
  day: 1 | 2;
  title: string;
  shortTitle: string;
  itemType: 'standalone' | 'case';
  correct: number;
  answered: number;
  total: number;
  percent: number;
}

export interface InbdeExamEvaluation {
  correct: number;
  answered: number;
  total: number;
  rawPercent: number;
  scaledScore: number;
  passed: boolean;
  sectionResults: InbdeSectionResult[];
  topicBreakdown: Record<string, { correct: number; total: number }>;
}

export function evaluateInbdeExam(
  questions: Question[],
  userAnswers: Record<number, number>,
  sections: InbdeSectionRange[]
): InbdeExamEvaluation {
  let correct = 0;
  let answered = 0;
  const topicBreakdown: Record<string, { correct: number; total: number }> = {};

  const effectiveSections: InbdeSectionRange[] = sections.length > 0
    ? sections
    : [{
        blueprint: INBDE_FULL_BLUEPRINT[0],
        start: 0,
        end: questions.length,
      }];

  const sectionResults: InbdeSectionResult[] = effectiveSections.map(sec => {
    let secCorrect = 0;
    let secAnswered = 0;
    const secTotal = Math.max(0, sec.end - sec.start);

    for (let i = sec.start; i < sec.end && i < questions.length; i++) {
      const q = questions[i];
      const tId = q.topicId || 'general';
      if (!topicBreakdown[tId]) {
        topicBreakdown[tId] = { correct: 0, total: 0 };
      }
      topicBreakdown[tId].total += 1;

      const picked = userAnswers[i];
      if (picked !== undefined) {
        answered += 1;
        secAnswered += 1;
        if (picked === q.correctAnswer) {
          correct += 1;
          secCorrect += 1;
          topicBreakdown[tId].correct += 1;
        }
      }
    }

    return {
      sectionNumber: sec.blueprint.sectionNumber,
      day: sec.blueprint.day,
      title: sec.blueprint.title,
      shortTitle: sec.blueprint.shortTitle,
      itemType: sec.blueprint.itemType,
      correct: secCorrect,
      answered: secAnswered,
      total: secTotal,
      percent: secTotal > 0 ? Math.round((secCorrect / secTotal) * 100) : 0,
    };
  });

  const total = questions.length;
  const rawPercent = total > 0 ? Math.round((correct / total) * 100) : 0;
  const scaledScore = estimateInbdeScaledScore(correct, total);

  return {
    correct,
    answered,
    total,
    rawPercent,
    scaledScore,
    passed: scaledScore >= INBDE_PASSING_SCALED_SCORE,
    sectionResults,
    topicBreakdown,
  };
}

export interface InbdeExamReviewData {
  mode: InbdeExamMode;
  evaluation: InbdeExamEvaluation;
  questions: Question[];
  userAnswers: Record<number, number>;
  markedIndices: number[];
}
