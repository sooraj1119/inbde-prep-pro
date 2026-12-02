/* eslint-disable react-hooks/set-state-in-effect */
import { getTotalQuestionCount } from './lib/questionsStore';
import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { getQuestions, loadTopicQuestions, loadAllQuestions } from './lib/questionsStore';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { Capacitor } from '@capacitor/core';
import { topics } from './lib/data';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  Clock,
  Coffee,
  Flag,
  LayoutGrid,
  Play,
  ShieldCheck,
  CheckCircle2,
  X,
} from 'lucide-react';
import { PaywallModal } from './PaywallModal';
import {
  getTopicProgress,
  usePremiumStatus,
  saveProgress,
  getFlaggedQuestions,
  toggleFlagQuestion,
  logSRSAnswer,
  getDueSRSQuestions,
  logQuizAttempt,
  getActiveMockExam,
  saveActiveMockExam,
  clearActiveMockExam,
  getMistakes,
  logMistake,
  removeMistake,
  awardBadge,
  getGamification,
} from './lib/storage';
import {
  INBDE_EXAM_MODES,
  buildInbdeSimulatedExam,
  evaluateInbdeExam,
  getSectionsForMode,
  type InbdeExamMode,
  type InbdeExamReviewData,
  type InbdeSectionRange,
} from './lib/inbdeExam';

import { QuizHeader } from './quiz/QuizHeader';
import { QuestionCard } from './quiz/QuestionCard';
import { ConfirmModal } from './ConfirmModal';
import { ResultBottomSheet } from './quiz/ResultBottomSheet';

interface Props {
  topicId: string;
  onFinish: (
    score: number,
    total: number,
    breakdown?: Record<string, { correct: number; total: number }>,
    examReviewData?: InbdeExamReviewData
  ) => void;
  onBack: () => void;
}

type SimPhase = 'setup' | 'section' | 'break' | 'day_break';
type NavFilter = 'all' | 'incomplete' | 'marked';

export function Quiz({ topicId, onFinish, onBack }: Props) {
  const checkAndAwardBadges = (totalAnswered: number, totalCorrect: number) => {
    const accuracy = totalAnswered > 0 ? (totalCorrect / totalAnswered) * 100 : 0;

    if (totalAnswered >= 1) awardBadge('first-step');
    if (totalAnswered >= 10) awardBadge('warm-up-10');
    if (totalAnswered >= 50) awardBadge('on-a-roll-50');
    if (totalAnswered >= 100) awardBadge('century-club-100');
    if (totalAnswered >= 250) awardBadge('quarter-millennium-250');
    if (totalAnswered >= 500) awardBadge('halfway-500');
    if (totalAnswered >= 1000) awardBadge('question-master-1000');
    if (totalAnswered >= 5000) awardBadge('elite-scholar-5000');

    if (totalAnswered >= 20 && accuracy >= 70) awardBadge('sharp-mind-70');
    if (totalAnswered >= 50 && accuracy >= 80) awardBadge('high-achiever-80');
    if (totalAnswered >= 100 && accuracy >= 90) awardBadge('diamond-standard-90');

    const gamif = getGamification();
    if (gamif.currentStreak >= 3) awardBadge('streak-3');
    if (gamif.currentStreak >= 7) awardBadge('streak-7');
    if (gamif.currentStreak >= 30) awardBadge('streak-30');
  };

  const isFlaggedMode = topicId === 'flagged';
  const isSimulatedMode = topicId === 'simulated';
  const isSRSMode = topicId === 'srs_review';
  const isMistakesMode = topicId === 'mistakes';
  const isSpecialMode = isSimulatedMode || isMistakesMode || isSRSMode || isFlaggedMode;

  const breakdownRef = useRef<Record<string, { correct: number; total: number }>>({});
  const sessionStartRef = useRef({ index: 0, score: 0 });
  const simFinishingRef = useRef(false);

  const [topicQuestions, setTopicQuestions] = useState<any[]>([]);
  const [totalAvailable, setTotalAvailable] = useState(0);
  const [topicName, setTopicName] = useState('');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [userAnswers, setUserAnswers] = useState<Record<number, number>>({});
  const selectedAnswer = userAnswers[currentIndex] ?? null;

  // Simulated INBDE exam state
  const [simMode, setSimMode] = useState<InbdeExamMode>('full');
  const [selectedSetupMode, setSelectedSetupMode] = useState<InbdeExamMode>('full');
  const [simPhase, setSimPhase] = useState<SimPhase>('setup');
  const [simSections, setSimSections] = useState<InbdeSectionRange[]>([]);
  const [simSectionIndex, setSimSectionIndex] = useState(0);
  const [simMarked, setSimMarked] = useState<number[]>([]);
  const [simSectionEndTime, setSimSectionEndTime] = useState<number | undefined>(undefined);
  const [simBreakEndTime, setSimBreakEndTime] = useState<number | undefined>(undefined);
  const [simBreakLeft, setSimBreakLeft] = useState(0);
  const [isBuildingExam, setIsBuildingExam] = useState(false);
  const [showNavigator, setShowNavigator] = useState(false);
  const [navFilter, setNavFilter] = useState<NavFilter>('all');
  const [showSubmitSectionConfirm, setShowSubmitSectionConfirm] = useState(false);

  const [isFlagged, setIsFlagged] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const cancelAudioRef = useRef(false);

  const stopSpeech = async () => {
    cancelAudioRef.current = true;
    try {
      if (Capacitor.isNativePlatform()) {
        await TextToSpeech.stop();
      } else {
        if (window.speechSynthesis) window.speechSynthesis.cancel();
      }
    } catch (e) { void e; }
  };

  const [timeLeft, setTimeLeft] = useState(6300); // 105 minutes per INBDE section
  const [isShuffled, setIsShuffled] = useState(false);
  const [showRestartConfirm, setShowRestartConfirm] = useState(false);
  const [showPaywall, setShowPaywall] = useState(false);

  const isPremium = usePremiumStatus();

  const formatTimer = (s: number) => {
    const safe = Math.max(0, s);
    const h = Math.floor(safe / 3600);
    const m = Math.floor((safe % 3600) / 60);
    const sec = safe % 60;
    return h > 0
      ? `${h}:${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`
      : `${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
  };

  const persistSimulatedState = (overrides: {
    questions?: any[];
    mode?: InbdeExamMode;
    sections?: InbdeSectionRange[];
    currentSectionIndex?: number;
    currentIndex?: number;
    phase?: 'section' | 'break' | 'day_break';
    userAnswers?: Record<number, number>;
    markedIndices?: number[];
    sectionEndTime?: number;
    breakEndTime?: number;
  }) => {
    const qs = overrides.questions ?? topicQuestions;
    const answers = overrides.userAnswers ?? userAnswers;
    const secs = overrides.sections ?? simSections;
    const secIdx = overrides.currentSectionIndex ?? simSectionIndex;
    const idx = overrides.currentIndex ?? currentIndex;
    const phase = overrides.phase ?? (simPhase === 'break' || simPhase === 'day_break' ? simPhase : 'section');
    const marked = overrides.markedIndices ?? simMarked;
    const sEnd = overrides.sectionEndTime !== undefined ? overrides.sectionEndTime : simSectionEndTime;
    const bEnd = overrides.breakEndTime !== undefined ? overrides.breakEndTime : simBreakEndTime;
    const mode = overrides.mode ?? simMode;

    saveActiveMockExam({
      questions: qs,
      currentIndex: idx,
      score: 0,
      endTime: sEnd,
      mode,
      sections: secs,
      currentSectionIndex: secIdx,
      phase,
      userAnswers: answers,
      markedIndices: marked,
      sectionEndTime: sEnd,
      breakEndTime: bEnd,
    });
  };

  const finalizeSimulatedExam = (
    questionsToScore: any[],
    finalAnswers: Record<number, number>,
    sectionsToScore: InbdeSectionRange[],
    finalMarked: number[],
    modeToScore: InbdeExamMode
  ) => {
    if (simFinishingRef.current) return;
    simFinishingRef.current = true;

    const evaluation = evaluateInbdeExam(questionsToScore, finalAnswers, sectionsToScore);

    // Log mistakes only after the simulated exam finishes (no mid-exam leakage)
    for (let i = 0; i < questionsToScore.length; i++) {
      const q = questionsToScore[i];
      const picked = finalAnswers[i];
      if (picked !== undefined && picked !== q.correctAnswer && q.topicId && q.id) {
        logMistake(`${q.topicId}-${q.id}`);
      }
    }

    if (evaluation.answered > 0) {
      logQuizAttempt('simulated', evaluation.correct, evaluation.total);
      checkAndAwardBadges(evaluation.answered, evaluation.correct);
    }

    clearActiveMockExam();
    onFinish(evaluation.correct, evaluation.total, evaluation.topicBreakdown, {
      mode: modeToScore,
      evaluation,
      questions: questionsToScore,
      userAnswers: finalAnswers,
      markedIndices: finalMarked,
    });
  };

  const startNextSection = (
    questionsList: any[],
    answersMap: Record<number, number>,
    sectionsList: InbdeSectionRange[],
    nextSecIdx: number,
    markedList: number[],
    modeVal: InbdeExamMode
  ) => {
    const nextSec = sectionsList[nextSecIdx];
    if (!nextSec) {
      finalizeSimulatedExam(questionsList, answersMap, sectionsList, markedList, modeVal);
      return;
    }
    const duration = nextSec.blueprint.durationSeconds;
    const newEndTime = Date.now() + duration * 1000;
    setSimPhase('section');
    setSimSectionIndex(nextSecIdx);
    setCurrentIndex(nextSec.start);
    setTimeLeft(duration);
    setSimSectionEndTime(newEndTime);
    setSimBreakEndTime(undefined);
    setSimBreakLeft(0);
    persistSimulatedState({
      questions: questionsList,
      mode: modeVal,
      sections: sectionsList,
      currentSectionIndex: nextSecIdx,
      currentIndex: nextSec.start,
      phase: 'section',
      userAnswers: answersMap,
      markedIndices: markedList,
      sectionEndTime: newEndTime,
      breakEndTime: undefined,
    });
  };

  const advanceAfterSection = (
    questionsList: any[],
    answersMap: Record<number, number>,
    sectionsList: InbdeSectionRange[],
    secIdx: number,
    markedList: number[],
    modeVal: InbdeExamMode
  ) => {
    const currentSec = sectionsList[secIdx];
    const nextSecIdx = secIdx + 1;

    if (!currentSec || nextSecIdx >= sectionsList.length) {
      finalizeSimulatedExam(questionsList, answersMap, sectionsList, markedList, modeVal);
      return;
    }

    stopSpeech();
    setIsPlayingAudio(false);
    setShowNavigator(false);
    setShowSubmitSectionConfirm(false);

    if (currentSec.blueprint.isDayTransitionAfter) {
      setSimPhase('day_break');
      setSimBreakEndTime(undefined);
      setSimBreakLeft(0);
      persistSimulatedState({
        questions: questionsList,
        mode: modeVal,
        sections: sectionsList,
        currentSectionIndex: secIdx,
        currentIndex: sectionsList[nextSecIdx].start,
        phase: 'day_break',
        userAnswers: answersMap,
        markedIndices: markedList,
        sectionEndTime: undefined,
        breakEndTime: undefined,
      });
    } else if (currentSec.blueprint.breakAfterSeconds > 0) {
      const breakEnd = Date.now() + currentSec.blueprint.breakAfterSeconds * 1000;
      setSimPhase('break');
      setSimBreakEndTime(breakEnd);
      setSimBreakLeft(currentSec.blueprint.breakAfterSeconds);
      persistSimulatedState({
        questions: questionsList,
        mode: modeVal,
        sections: sectionsList,
        currentSectionIndex: secIdx,
        currentIndex: sectionsList[nextSecIdx].start,
        phase: 'break',
        userAnswers: answersMap,
        markedIndices: markedList,
        sectionEndTime: undefined,
        breakEndTime: breakEnd,
      });
    } else {
      startNextSection(questionsList, answersMap, sectionsList, nextSecIdx, markedList, modeVal);
    }
  };

  const handleStartNewSimulatedExam = async (chosenMode: InbdeExamMode) => {
    setIsBuildingExam(true);
    try {
      clearActiveMockExam();
      simFinishingRef.current = false;
      await loadAllQuestions();
      const allQs = [...getQuestions()];
      const allowedTopicIds = isPremium
        ? undefined
        : topics.filter(t => !t.isPremiumOnly).map(t => t.id);

      const built = buildInbdeSimulatedExam(allQs, chosenMode, allowedTopicIds);
      const firstSec = built.sections[0];
      const firstDuration = firstSec ? firstSec.blueprint.durationSeconds : 6300;
      const firstEndTime = Date.now() + firstDuration * 1000;

      breakdownRef.current = {};
      setSimMode(chosenMode);
      setSimSections(built.sections);
      setSimSectionIndex(0);
      setSimPhase('section');
      setTopicQuestions(built.questions);
      setCurrentIndex(0);
      setScore(0);
      setUserAnswers({});
      setSimMarked([]);
      setTimeLeft(firstDuration);
      setSimSectionEndTime(firstEndTime);
      setSimBreakEndTime(undefined);
      setSimBreakLeft(0);
      setTopicName('Simulated INBDE Exam');

      saveActiveMockExam({
        questions: built.questions,
        currentIndex: 0,
        score: 0,
        endTime: firstEndTime,
        mode: chosenMode,
        sections: built.sections,
        currentSectionIndex: 0,
        phase: 'section',
        userAnswers: {},
        markedIndices: [],
        sectionEndTime: firstEndTime,
      });
    } finally {
      setIsBuildingExam(false);
    }
  };

  const handleFinish = () => {
    if (!isSpecialMode) {
      saveProgress(topicId, score, topicQuestions.length, 0, true, topicQuestions.length);
    }
    if (isSimulatedMode) {
      finalizeSimulatedExam(topicQuestions, userAnswers, simSections, simMarked, simMode);
      return;
    }
    recordSessionAttempt(score, currentIndex + (selectedAnswer !== null ? 1 : 0));
    onFinish(score, topicQuestions.length, breakdownRef.current);
  };

  const question = topicQuestions[currentIndex];

  const recordSessionAttempt = (finalScore: number, finalIndex: number) => {
    if (isFlaggedMode || isMistakesMode || isSRSMode || isSimulatedMode) return;
    const sessionAnswered = finalIndex - sessionStartRef.current.index;
    const sessionScore = finalScore - sessionStartRef.current.score;
    if (sessionAnswered > 0) {
      logQuizAttempt(topicId, sessionScore, sessionAnswered);
    }
    sessionStartRef.current = { index: finalIndex, score: finalScore };
  };

  useEffect(() => {
    const init = async () => {
      let qList: any[] = [];
      const currentPremium = isPremium;

      if (isSimulatedMode) {
        const activeMock = getActiveMockExam();
        const premiumIds = topics.filter(t => t.isPremiumOnly).map(t => t.id);
        const hasPremiumQuestions = activeMock?.questions
          ? activeMock.questions.some((q: any) => premiumIds.includes(q.topicId))
          : false;

        const hasValidSections = Array.isArray(activeMock?.sections) && activeMock.sections.length > 0;

        if (
          activeMock &&
          activeMock.questions &&
          activeMock.questions.length > 0 &&
          hasValidSections &&
          (currentPremium || !hasPremiumQuestions)
        ) {
          const restoredMode: InbdeExamMode = activeMock.mode || 'full';
          const restoredSections: InbdeSectionRange[] = activeMock.sections as InbdeSectionRange[];
          const restoredSecIdx = Math.min(
            Math.max(0, activeMock.currentSectionIndex ?? 0),
            restoredSections.length - 1
          );
          const restoredAnswers = activeMock.userAnswers || {};
          const restoredMarked = activeMock.markedIndices || [];
          const restoredPhase = activeMock.phase || 'section';

          setSimMode(restoredMode);
          setSimSections(restoredSections);
          setUserAnswers(restoredAnswers);
          setSimMarked(restoredMarked);
          setTopicQuestions(activeMock.questions);
          setTopicName('Simulated INBDE Exam');

          if (restoredPhase === 'section') {
            const secEnd = activeMock.sectionEndTime ?? activeMock.endTime;
            const remaining = secEnd ? Math.floor((secEnd - Date.now()) / 1000) : 6300;
            if (remaining <= 0) {
              setInitialized(true);
              advanceAfterSection(
                activeMock.questions,
                restoredAnswers,
                restoredSections,
                restoredSecIdx,
                restoredMarked,
                restoredMode
              );
              return;
            }
            const activeSec = restoredSections[restoredSecIdx];
            const clampedIdx = Math.min(
              Math.max(activeSec.start, activeMock.currentIndex || activeSec.start),
              Math.max(activeSec.start, activeSec.end - 1)
            );
            setSimPhase('section');
            setSimSectionIndex(restoredSecIdx);
            setCurrentIndex(clampedIdx);
            setTimeLeft(remaining);
            setSimSectionEndTime(secEnd);
          } else if (restoredPhase === 'break') {
            const bEnd = activeMock.breakEndTime;
            const bRemaining = bEnd ? Math.floor((bEnd - Date.now()) / 1000) : 0;
            if (bRemaining <= 0) {
              const nextSecIdx = restoredSecIdx + 1;
              setInitialized(true);
              startNextSection(
                activeMock.questions,
                restoredAnswers,
                restoredSections,
                nextSecIdx,
                restoredMarked,
                restoredMode
              );
              return;
            }
            setSimPhase('break');
            setSimSectionIndex(restoredSecIdx);
            setSimBreakEndTime(bEnd);
            setSimBreakLeft(bRemaining);
          } else {
            setSimPhase('day_break');
            setSimSectionIndex(restoredSecIdx);
          }

          setInitialized(true);
          return;
        } else {
          if (activeMock && (!hasValidSections || (!currentPremium && hasPremiumQuestions))) {
            clearActiveMockExam();
          }
          setTopicName('Simulated INBDE Exam');
          setSimPhase('setup');
          setInitialized(true);
          return;
        }
      } else if (isFlaggedMode || isMistakesMode || isSRSMode) {
        let targetIds: string[] = [];
        if (isFlaggedMode) {
          targetIds = getFlaggedQuestions();
          setTopicName('Flagged Review');
        } else if (isMistakesMode) {
          if (!currentPremium) {
            setShowPaywall(true);
            setInitialized(true);
            return;
          }
          targetIds = getMistakes();
          setTopicName('Weakness Drilling');
        } else if (isSRSMode) {
          if (!currentPremium) {
            setShowPaywall(true);
            setInitialized(true);
            return;
          }
          targetIds = getDueSRSQuestions();
          setTopicName('Daily SRS Review');
        }

        if (targetIds.length === 0) {
          qList = [];
        } else {
          const neededTopics = Array.from(new Set(targetIds.map(id => String(id).split('-')[0]))).filter(Boolean);
          await Promise.all(neededTopics.map(t => loadTopicQuestions(t).catch(() => [])));
          const allQs = getQuestions();
          qList = allQs.filter((q: any) => targetIds.includes(q.topicId + '-' + q.id));
        }
      } else {
        const selectedTopic = topics.find(t => t.id === topicId);
        if (selectedTopic?.isPremiumOnly && !currentPremium) {
          setShowPaywall(true);
          setInitialized(true);
          return;
        }
        qList = await loadTopicQuestions(topicId);
        setTopicName(selectedTopic?.name || '');
      }

      if (!isSimulatedMode) {
        setTotalAvailable(qList.length);
        if (!currentPremium) qList = qList.slice(0, 100);
      }

      if (!isSpecialMode) {
        const progress = getTopicProgress(topicId);
        if (progress) {
          if (!progress.isFinished) {
            let loadedIndex = progress.currentIndex;
            if (loadedIndex >= qList.length) {
              loadedIndex = 0;
              setCurrentIndex(0);
              setScore(0);
              sessionStartRef.current = { index: 0, score: 0 };
              saveProgress(topicId, 0, qList.length, 0, false, 0);
            } else {
              const safeScore = Math.min(progress.currentScore, loadedIndex);
              setCurrentIndex(loadedIndex);
              setScore(safeScore);
              sessionStartRef.current = { index: loadedIndex, score: safeScore };
            }
          } else {
            const previousAnswered = progress.questionsAnswered || progress.totalQuestions || 0;
            if (previousAnswered > 0 && previousAnswered < qList.length) {
              const resumeIndex = previousAnswered;
              const carryScore = Math.min(progress.highestScore || progress.currentScore || 0, resumeIndex);
              setCurrentIndex(resumeIndex);
              setScore(carryScore);
              sessionStartRef.current = { index: resumeIndex, score: carryScore };
              saveProgress(topicId, carryScore, qList.length, resumeIndex, false, resumeIndex);
            }
          }
        }
      }

      setTopicQuestions(qList);
      setInitialized(true);
    };

    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topicId, isSimulatedMode, isFlaggedMode, isSRSMode]);

  useEffect(() => {
    if (topicQuestions.length > 0 && initialized) {
      const currentQuestion = topicQuestions[currentIndex];
      if (currentQuestion && currentQuestion.id) {
        const currentFlags = getFlaggedQuestions();
        const compositeId = currentQuestion.topicId + '-' + currentQuestion.id;
        setIsFlagged(currentFlags.includes(compositeId));
      }
    }
  }, [currentIndex, topicQuestions, initialized]);

  useEffect(() => {
    if (!isSimulatedMode || !initialized || simPhase !== 'section' || topicQuestions.length === 0) return;
    if (timeLeft <= 0) {
      advanceAfterSection(topicQuestions, userAnswers, simSections, simSectionIndex, simMarked, simMode);
      return;
    }
    const timerId = setInterval(() => setTimeLeft(t => t - 1), 1000);
    return () => clearInterval(timerId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSimulatedMode, initialized, simPhase, timeLeft, topicQuestions.length, simSectionIndex]);

  useEffect(() => {
    if (!isSimulatedMode || !initialized || simPhase !== 'break') return;
    if (simBreakLeft <= 0) {
      startNextSection(topicQuestions, userAnswers, simSections, simSectionIndex + 1, simMarked, simMode);
      return;
    }
    const timerId = setInterval(() => setSimBreakLeft(t => t - 1), 1000);
    return () => clearInterval(timerId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSimulatedMode, initialized, simPhase, simBreakLeft, simSectionIndex]);

  useEffect(() => {
    return () => { stopSpeech(); };
  }, []);

  const currentSection: InbdeSectionRange | undefined = isSimulatedMode
    ? simSections[simSectionIndex]
    : undefined;

  const handleSelect = (index: number) => {
    if (!question) return;

    if (isSimulatedMode) {
      const nextAnswers = { ...userAnswers, [currentIndex]: index };
      setUserAnswers(nextAnswers);
      persistSimulatedState({ userAnswers: nextAnswers });
      return;
    }

    if (userAnswers[currentIndex] !== undefined) return;
    setUserAnswers(prev => ({ ...prev, [currentIndex]: index }));
    const isAnsCorrect = index === question.correctAnswer;
    let newScore = score;
    if (isAnsCorrect) {
      newScore = score + 1;
      setScore(newScore);
    }

    if (!isAnsCorrect) {
      logMistake(question.topicId + '-' + question.id);
    } else if (isMistakesMode) {
      removeMistake(question.topicId + '-' + question.id);
    }

    if (!isFlaggedMode && !isMistakesMode) logSRSAnswer(question.topicId + '-' + question.id, isAnsCorrect);

    if (!isSpecialMode) {
      saveProgress(topicId, newScore, topicQuestions.length, currentIndex, false, currentIndex + 1);
      checkAndAwardBadges(currentIndex + 1, newScore);
    }
  };

  const handlePrev = () => {
    const minIdx = isSimulatedMode && currentSection ? currentSection.start : 0;
    if (currentIndex > minIdx) {
      const prevIdx = currentIndex - 1;
      setCurrentIndex(prevIdx);
      stopSpeech();
      setIsPlayingAudio(false);
      if (isSimulatedMode) {
        persistSimulatedState({ currentIndex: prevIdx });
      }
    }
  };

  const handleNext = () => {
    if (isSimulatedMode && currentSection) {
      if (currentIndex < currentSection.end - 1) {
        const nextIdx = currentIndex + 1;
        setCurrentIndex(nextIdx);
        stopSpeech();
        setIsPlayingAudio(false);
        persistSimulatedState({ currentIndex: nextIdx });
      } else {
        setShowSubmitSectionConfirm(true);
      }
      return;
    }

    if (currentIndex < topicQuestions.length - 1) {
      const nextIdx = currentIndex + 1;
      setCurrentIndex(nextIdx);
      stopSpeech();
      setIsPlayingAudio(false);

      if (!isSpecialMode) {
        saveProgress(topicId, score, topicQuestions.length, nextIdx, false, currentIndex + 1);
      }
    } else {
      handleFinish();
    }
  };

  const handleJumpToExamIndex = (targetIdx: number) => {
    if (!currentSection) return;
    if (targetIdx < currentSection.start || targetIdx >= currentSection.end) return;
    setCurrentIndex(targetIdx);
    setShowNavigator(false);
    stopSpeech();
    setIsPlayingAudio(false);
    persistSimulatedState({ currentIndex: targetIdx });
  };

  const handleToggleMarkForReview = () => {
    if (!isSimulatedMode) return;
    const exists = simMarked.includes(currentIndex);
    const nextMarked = exists
      ? simMarked.filter(i => i !== currentIndex)
      : [...simMarked, currentIndex];
    setSimMarked(nextMarked);
    persistSimulatedState({ markedIndices: nextMarked });
  };

  const handleToggleFlag = () => {
    if (!question) return;
    const flagged = toggleFlagQuestion(question.topicId + '-' + question.id);
    setIsFlagged(flagged);
  };

  const handleToggleShuffle = () => {
    if (!isShuffled) {
      setTopicQuestions(prev => {
        const done = prev.slice(0, currentIndex);
        const remaining = [...prev.slice(currentIndex)].sort(() => Math.random() - 0.5);
        return [...done, ...remaining];
      });
    } else {
      if (!isSimulatedMode) {
        if (isFlaggedMode || isMistakesMode || isSRSMode) {
          const allQs = getQuestions();
          let qList: any[] = [];
          if (isFlaggedMode) {
            const flags = getFlaggedQuestions();
            qList = allQs.filter(q => flags.includes(q.topicId + '-' + q.id));
          } else if (isMistakesMode) {
            const mistakes = getMistakes();
            qList = allQs.filter(q => mistakes.includes(q.topicId + '-' + q.id));
          } else if (isSRSMode) {
            const dueIds = getDueSRSQuestions();
            qList = allQs.filter(q => dueIds.includes(q.topicId + '-' + q.id));
          }
          setTopicQuestions(qList);
        } else {
          loadTopicQuestions(topicId).then(qList => {
            if (!isPremium) qList = qList.slice(0, 100);
            setTopicQuestions(qList);
          });
        }
      }
    }

    setIsShuffled(prev => !prev);
    setUserAnswers({});
  };

  const handleRestartTopic = () => {
    setCurrentIndex(0);
    setScore(0);
    setUserAnswers({});
    sessionStartRef.current = { index: 0, score: 0 };
    saveProgress(topicId, 0, topicQuestions.length, 0, false, 0);
  };

  const handleRestartMockExam = () => {
    clearActiveMockExam();
    simFinishingRef.current = false;
    breakdownRef.current = {};
    setTopicQuestions([]);
    setSimSections([]);
    setSimSectionIndex(0);
    setCurrentIndex(0);
    setScore(0);
    setUserAnswers({});
    setSimMarked([]);
    setSimSectionEndTime(undefined);
    setSimBreakEndTime(undefined);
    setSimBreakLeft(0);
    setShowNavigator(false);
    setShowSubmitSectionConfirm(false);
    setSimPhase('setup');
  };

  const playAudio = async (elementId: string, fallbackText: string) => {
    if (isPlayingAudio) {
      stopSpeech();
      setIsPlayingAudio(false);
      return;
    }

    cancelAudioRef.current = false;
    setIsPlayingAudio(true);

    const el = document.getElementById(elementId);
    let textToRead = el?.innerText || fallbackText;
    textToRead = textToRead.replace(/([A-D])\s/g, '$1. ');

    const chunks = (textToRead.match(/[^.!?\n]+[.!?\n]+/g) || [textToRead])
      .map(c => c.trim())
      .filter(c => c.length > 0);

    const isFrench = document.cookie.includes('googtrans=/en/fr');
    const lang = isFrench ? 'fr-FR' : 'en-US';

    if (Capacitor.isNativePlatform()) {
      try {
        for (let i = 0; i < chunks.length; i++) {
          if (cancelAudioRef.current) break;
          await TextToSpeech.speak({
            text: chunks[i],
            lang: lang,
            rate: 1.0,
            pitch: 1.0,
            category: 'playback',
          });
        }
      } catch (e) {
        console.error('TTS Native Error', e);
      }
      setIsPlayingAudio(false);
    } else {
      if (!window.speechSynthesis) {
        setIsPlayingAudio(false);
        return;
      }

      const playChunk = (index: number) => {
        if (cancelAudioRef.current || index >= chunks.length) {
          setIsPlayingAudio(false);
          return;
        }
        const utterance = new SpeechSynthesisUtterance(chunks[index]);
        utterance.lang = lang;
        utterance.onend = () => playChunk(index + 1);
        utterance.onerror = () => setIsPlayingAudio(false);
        window.speechSynthesis.speak(utterance);
      };

      playChunk(0);
    }
  };

  const handleBackClick = () => {
    stopSpeech();
    recordSessionAttempt(score, currentIndex + (selectedAnswer !== null ? 1 : 0));
    onBack();
  };

  const lastRecordedRef = useRef({ score: 0, index: 0 });
  const stateRef = useRef({ score, currentIndex, selectedAnswer, topicId });

  useEffect(() => {
    stateRef.current = { score, currentIndex, selectedAnswer, topicId };
  }, [score, currentIndex, selectedAnswer, topicId]);

  useEffect(() => {
    return () => {
      const { score: finalScore, currentIndex: finalIdx, selectedAnswer: selAns, topicId: tid } = stateRef.current;
      if (['simulated', 'flagged', 'mistakes', 'srs_review'].includes(tid)) return;
      const finalIndex = finalIdx + (selAns !== null ? 1 : 0);

      if (finalIndex > sessionStartRef.current.index && (finalIndex !== lastRecordedRef.current.index || finalScore !== lastRecordedRef.current.score)) {
        const sessionAnswered = finalIndex - sessionStartRef.current.index;
        const sessionScore = finalScore - sessionStartRef.current.score;
        if (sessionAnswered > 0) {
          logQuizAttempt(tid, sessionScore, sessionAnswered);
          lastRecordedRef.current = { score: finalScore, index: finalIndex };
        }
      }
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (isSimulatedMode && simPhase !== 'section') return;

      if (isSimulatedMode) {
        if (['1', 'a', 'A'].includes(e.key)) handleSelect(0);
        else if (['2', 'b', 'B'].includes(e.key)) handleSelect(1);
        else if (['3', 'c', 'C'].includes(e.key)) handleSelect(2);
        else if (['4', 'd', 'D'].includes(e.key)) handleSelect(3);
        else if (e.key === 'ArrowRight') handleNext();
        else if (e.key === 'ArrowLeft') handlePrev();
        else if (e.key === 'm' || e.key === 'M' || e.key === 'f' || e.key === 'F') handleToggleMarkForReview();
        return;
      }

      if (selectedAnswer === null) {
        if (['1', 'a', 'A'].includes(e.key)) handleSelect(0);
        else if (['2', 'b', 'B'].includes(e.key)) handleSelect(1);
        else if (['3', 'c', 'C'].includes(e.key)) handleSelect(2);
        else if (['4', 'd', 'D'].includes(e.key)) handleSelect(3);
      } else {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleNext(); }
      }

      if (e.key === 'f' || e.key === 'F') handleToggleFlag();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAnswer, currentIndex, topicQuestions, isSimulatedMode, simPhase, simMarked]);

  useEffect(() => {
    let startX = 0;
    let startY = 0;

    const onStart = (e: TouchEvent) => {
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
    };

    const onEnd = (e: TouchEvent) => {
      if (isSimulatedMode && simPhase !== 'section') return;
      const dx = e.changedTouches[0].clientX - startX;
      const dy = e.changedTouches[0].clientY - startY;

      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        if (dx < 0) {
          if (isSimulatedMode || selectedAnswer !== null) handleNext();
        } else if (dx > 0) {
          if (isSimulatedMode) {
            handlePrev();
          } else {
            if (currentIndex === 0) handleBackClick();
            else handlePrev();
          }
        }
      }
    };

    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchend', onEnd, { passive: true });
    return () => {
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchend', onEnd);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAnswer, currentIndex, isSimulatedMode, simPhase]);

  const isLockedForFreeUser = !isPremium && (isSRSMode || isMistakesMode || !!topics.find(t => t.id === topicId)?.isPremiumOnly);

  if (isSimulatedMode && initialized && simPhase === 'setup') {
    const setupSections = getSectionsForMode(selectedSetupMode);
    return (
      <div style={{ padding: 'clamp(0.75rem, 3vw, 1.25rem)', maxWidth: '820px', margin: '0 auto', width: '100%' }}>
        <button
          id="quiz-back-button"
          onClick={onBack}
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-secondary)', marginBottom: '1.25rem', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
        >
          <ArrowLeft size={20} /> Back
        </button>

        <div className="glass-panel" style={{ padding: 'clamp(1.25rem, 4vw, 2rem)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
            <ShieldCheck size={28} color="var(--accent-color)" />
            <h2 style={{ margin: 0, fontSize: 'clamp(1.3rem, 4.5vw, 1.7rem)', color: 'var(--text-primary)' }}>
              INBDE Simulated Exam Setup
            </h2>
          </div>
          <p style={{ margin: '0 0 1.25rem', color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: 1.5 }}>
            Select your simulation format. Follows strict JCNDE Prometric exam rules: <strong>105 minutes per section</strong>, no unused time carryover, no mid-exam answer reveal, and locked sections once submitted.
          </p>

          {!isPremium && (
            <div style={{ marginBottom: '1.25rem', padding: '0.85rem 1rem', borderRadius: 'var(--radius-md)', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.3)', color: '#b45309', fontSize: '0.88rem', lineHeight: 1.45 }}>
              <strong>Free Tier Scope:</strong> Questions are sampled proportionally from your 7 unlocked subjects (6,500 items). Upgrade to Pro for proportional sampling across all 14 JCNDE INBDE subjects.
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.85rem', marginBottom: '1.5rem' }}>
            {INBDE_EXAM_MODES.map((opt) => {
              const active = selectedSetupMode === opt.mode;
              return (
                <button
                  key={opt.mode}
                  data-testid={`sim-mode-${opt.mode}`}
                  onClick={() => setSelectedSetupMode(opt.mode)}
                  style={{
                    textAlign: 'left',
                    padding: '1rem 1.1rem',
                    borderRadius: 'var(--radius-md)',
                    background: active ? 'rgba(2, 132, 199, 0.1)' : 'var(--surface-color)',
                    border: active ? '2px solid var(--accent-color)' : '1px solid var(--border-color)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.4rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', width: '100%' }}>
                    <span style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>{opt.title}</span>
                    {opt.badge && (
                      <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '0.15rem 0.5rem', borderRadius: '999px', background: 'var(--accent-color)', color: '#fff' }}>
                        {opt.badge}
                      </span>
                    )}
                  </div>
                  <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>{opt.subtitle}</span>
                  <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.25rem', fontSize: '0.78rem', fontWeight: 600, color: 'var(--accent-color)' }}>
                    <span>{opt.totalQuestions} Qs</span>
                    <span>•</span>
                    <span>{opt.sectionsLabel}</span>
                  </div>
                </button>
              );
            })}
          </div>

          <div style={{ background: 'var(--surface-hover)', borderRadius: 'var(--radius-md)', padding: '1rem', marginBottom: '1.5rem', border: '1px solid var(--border-color)' }}>
            <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)', marginBottom: '0.6rem' }}>
              Section Schedule ({setupSections.reduce((a, s) => a + s.questionCount, 0)} Items Total)
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              {setupSections.map((sec) => (
                <div key={sec.sectionNumber} style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{sec.title}</span>
                    <span translate="no">{sec.questionCount} Qs • 105 min</span>
                  </div>
                  {sec.breakLabel && (
                    <div style={{ fontSize: '0.78rem', color: 'var(--accent-color)', paddingLeft: '0.75rem' }}>
                      ↳ {sec.breakLabel}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <button
            data-testid="start-inbde-exam-btn"
            disabled={isBuildingExam}
            onClick={() => handleStartNewSimulatedExam(selectedSetupMode)}
            className="primary-btn"
            style={{ width: '100%', padding: '0.95rem 1.25rem', fontSize: '1.05rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.6rem' }}
          >
            <Play size={18} />
            <span>{isBuildingExam ? 'Generating Proportionally Sampled INBDE Exam...' : 'Begin Simulated INBDE Exam'}</span>
          </button>
        </div>
      </div>
    );
  }

  if (isSimulatedMode && initialized && (simPhase === 'break' || simPhase === 'day_break')) {
    const completedSec = simSections[simSectionIndex];
    const nextSec = simSections[simSectionIndex + 1];
    const isDayTransition = simPhase === 'day_break';
    let completedAnswered = 0;
    if (completedSec) {
      for (let i = completedSec.start; i < completedSec.end; i++) {
        if (userAnswers[i] !== undefined) completedAnswered++;
      }
    }

    return (
      <div style={{ padding: 'clamp(0.75rem, 3vw, 1.25rem)', maxWidth: '720px', margin: '1rem auto', width: '100%' }}>
        <div className="glass-panel" style={{ padding: 'clamp(1.5rem, 4vw, 2.5rem)', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1.25rem' }}>
          <div style={{ background: 'rgba(2, 132, 199, 0.12)', padding: '1rem', borderRadius: '50%', color: 'var(--accent-color)' }}>
            <Coffee size={36} />
          </div>

          <div>
            <h2 style={{ margin: '0 0 0.4rem', color: 'var(--text-primary)', fontSize: 'clamp(1.3rem, 4.5vw, 1.75rem)' }}>
              {isDayTransition ? 'Day 1 Complete — Ready for Day 2' : (completedSec?.blueprint.breakLabel || 'Optional Scheduled Break')}
            </h2>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: 1.5 }}>
              {completedSec ? `${completedSec.blueprint.title} submitted (${completedAnswered}/${completedSec.end - completedSec.start} answered).` : 'Section submitted.'}{' '}
              Previously submitted sections are locked.
            </p>
          </div>

          {!isDayTransition && (
            <div translate="no" style={{ background: 'var(--surface-hover)', padding: '1rem 2rem', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-secondary)', fontWeight: 700 }}>
                Break Time Remaining
              </div>
              <div style={{ fontSize: '2.25rem', fontWeight: 800, color: 'var(--accent-color)', fontVariantNumeric: 'tabular-nums' }}>
                {formatTimer(simBreakLeft)}
              </div>
            </div>
          )}

          {isDayTransition && (
            <div style={{ background: 'var(--surface-hover)', padding: '1rem 1.25rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.5, textAlign: 'left' }}>
              <strong>JCNDE Day 2 Format:</strong> Day 2 consists of 140 clinical patient case-based items split across <strong>Section 5 (70 Qs, 105 min)</strong> and <strong>Section 6 (70 Qs, 105 min)</strong> with an optional 15-minute break in between. Your progress is automatically saved if you wish to exit and resume Day 2 later.
            </div>
          )}

          {nextSec && (
            <div style={{ fontSize: '0.9rem', color: 'var(--text-primary)', fontWeight: 600 }}>
              Up Next: {nextSec.blueprint.title} ({nextSec.end - nextSec.start} Questions • 105 Minutes)
            </div>
          )}

          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'center', width: '100%' }}>
            <button
              data-testid="begin-next-section-btn"
              onClick={() => startNextSection(topicQuestions, userAnswers, simSections, simSectionIndex + 1, simMarked, simMode)}
              className="primary-btn"
              style={{ padding: '0.9rem 1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
            >
              <span>{isDayTransition ? 'Begin Day 2 (Section 5)' : 'Begin Next Section Now'}</span>
              <ArrowRight size={18} />
            </button>
            <button
              onClick={onBack}
              style={{
                padding: '0.9rem 1.25rem',
                borderRadius: 'var(--radius-full)',
                border: '1px solid var(--border-color)',
                background: 'var(--surface-color)',
                color: 'var(--text-primary)',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Save &amp; Exit for Later
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!initialized || topicQuestions.length === 0 || !question) {
    return (
      <>
        {initialized ? (
          <div style={{ padding: '2rem', textAlign: 'center', marginTop: '4rem' }}>
            <h2>
              {isFlaggedMode
                ? 'No flagged questions.'
                : isSRSMode
                  ? (isPremium ? 'No questions due for review.' : 'Daily SRS Review is a Pro feature.')
                  : isMistakesMode
                    ? (isPremium ? 'No mistakes saved for review.' : 'Weakness Drilling is a Pro feature.')
                    : (!isPremium && topics.find(t => t.id === topicId)?.isPremiumOnly)
                      ? 'This topic is a Pro feature.'
                      : 'No questions available.'}
            </h2>
            <button onClick={onBack} className="primary-btn" style={{ marginTop: '2rem' }}>Go Back</button>
          </div>
        ) : null}
        <PaywallModal
          isOpen={showPaywall}
          onClose={() => {
            setShowPaywall(false);
            if (isLockedForFreeUser) onBack();
          }}
          feature={isSRSMode ? 'Daily Spaced Repetition' : isMistakesMode ? 'Weakness Drilling' : (topics.find(t => t.id === topicId)?.name || 'Pro Features')}
        />
      </>
    );
  }

  const sectionStart = currentSection ? currentSection.start : 0;
  const sectionEnd = currentSection ? currentSection.end : topicQuestions.length;
  const sectionLen = Math.max(1, sectionEnd - sectionStart);
  const sectionLocalIndex = currentIndex - sectionStart;

  let answeredInSectionCount = 0;
  let markedInSectionCount = 0;
  if (isSimulatedMode && currentSection) {
    for (let i = sectionStart; i < sectionEnd; i++) {
      if (userAnswers[i] !== undefined) answeredInSectionCount++;
      if (simMarked.includes(i)) markedInSectionCount++;
    }
  }
  const unansweredInSectionCount = sectionLen - answeredInSectionCount;

  const progressPercentage = isSimulatedMode
    ? ((sectionLocalIndex + 1) / sectionLen) * 100
    : ((currentIndex + (selectedAnswer !== null ? 1 : 0)) / topicQuestions.length) * 100;

  return (
    <div style={{ padding: 'clamp(0.5rem, 3vw, 1rem)', paddingBottom: isSimulatedMode ? '6.5rem' : (selectedAnswer !== null ? '65vh' : '12vh'), maxWidth: '800px', margin: '0 auto', width: '100%' }}>
      <button
        id="quiz-back-button"
        onClick={handleBackClick}
        style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-secondary)', marginBottom: '1.25rem', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
      >
        <ArrowLeft size={20} /> Back
      </button>

      {isSimulatedMode && currentSection && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.85rem', padding: '0.6rem 0.9rem', borderRadius: 'var(--radius-md)', background: 'var(--surface-hover)', border: '1px solid var(--border-color)', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
          <span>
            <strong style={{ color: 'var(--text-primary)' }}>Day {currentSection.blueprint.day}</strong> • Section {simSectionIndex + 1} of {simSections.length} ({currentSection.blueprint.itemType === 'case' ? 'Case-Based' : 'Standalone'})
          </span>
          <span>Strict Mode: answers &amp; rationales unlock after submission</span>
        </div>
      )}

      {!isPremium && !isSimulatedMode && totalAvailable > 100 && (
        <div
          onClick={() => setShowPaywall(true)}
          style={{ background: 'linear-gradient(135deg, rgba(245,158,11,0.12) 0%, rgba(217,119,6,0.12) 100%)', border: '1px solid rgba(245,158,11,0.3)', padding: '0.75rem 1.25rem', borderRadius: 'var(--radius-md)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', cursor: 'pointer', flexWrap: 'wrap', gap: '0.5rem' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#d97706', fontSize: '0.9rem', fontWeight: 600 }}>
            <span translate="no">Free Tier Preview: Viewing {topicQuestions.length}/{totalAvailable} questions.</span>
          </div>
          <button
            onClick={(e) => { e.stopPropagation(); setShowPaywall(true); }}
            style={{
              background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
              color: 'white',
              border: 'none',
              padding: '0.4rem 1rem',
              borderRadius: '20px',
              fontWeight: 700,
              fontSize: '0.85rem',
              cursor: 'pointer',
              boxShadow: '0 2px 8px rgba(217, 119, 6, 0.3)',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}
          >
            Unlock All
          </button>
        </div>
      )}

      <QuizHeader
        topicName={topicName}
        isSimulatedMode={isSimulatedMode}
        isSRSMode={isSRSMode}
        isFlaggedMode={isFlaggedMode}
        timeLeft={timeLeft}
        isShuffled={isShuffled}
        onToggleShuffle={handleToggleShuffle}
        onRestartMockExam={() => setShowRestartConfirm(true)}
        onRestartTopic={() => setShowRestartConfirm(true)}
        isFlagged={isFlagged}
        onToggleFlag={handleToggleFlag}
        currentIndex={currentIndex}
        totalQuestions={topicQuestions.length}
        progressPercentage={progressPercentage}
        formatTime={formatTimer}
        sectionShortTitle={currentSection?.blueprint.shortTitle}
        sectionQuestionIndex={sectionLocalIndex}
        sectionQuestionCount={sectionLen}
        isMarkedForReview={simMarked.includes(currentIndex)}
        onToggleMarkForReview={handleToggleMarkForReview}
        onOpenNavigator={() => setShowNavigator(true)}
        answeredInSectionCount={answeredInSectionCount}
        markedInSectionCount={markedInSectionCount}
      />

      <QuestionCard
        question={question}
        currentIndex={currentIndex}
        selectedAnswer={selectedAnswer}
        isAnswered={!isSimulatedMode && selectedAnswer !== null}
        isSimulatedMode={isSimulatedMode}
        isCaseSection={Boolean(isSimulatedMode && currentSection?.blueprint.itemType === 'case')}
        onSelect={handleSelect}
        isPlayingAudio={isPlayingAudio}
        onToggleAudio={playAudio}
      />

      {isSimulatedMode ? (
        <div
          style={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            background: 'var(--surface-color)',
            borderTop: '1px solid var(--border-color)',
            boxShadow: '0 -6px 24px rgba(0,0,0,0.12)',
            zIndex: 180,
            padding: '0.85rem 1rem',
            paddingBottom: 'calc(0.85rem + env(safe-area-inset-bottom))',
          }}
        >
          <div style={{ maxWidth: '800px', margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              data-testid="sim-prev-btn"
              onClick={handlePrev}
              disabled={currentIndex <= sectionStart}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.35rem',
                padding: '0.6rem 0.95rem', borderRadius: 'var(--radius-full)',
                border: '1px solid var(--border-color)',
                background: 'var(--surface-hover)',
                color: 'var(--text-primary)',
                fontWeight: 600,
                cursor: currentIndex <= sectionStart ? 'not-allowed' : 'pointer',
                opacity: currentIndex <= sectionStart ? 0.45 : 1,
              }}
            >
              <ChevronLeft size={18} /> <span>Prev</span>
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <button
                onClick={handleToggleMarkForReview}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.35rem',
                  padding: '0.6rem 0.9rem', borderRadius: 'var(--radius-full)',
                  border: simMarked.includes(currentIndex) ? '1px solid #f59e0b' : '1px solid var(--border-color)',
                  background: simMarked.includes(currentIndex) ? 'rgba(245, 158, 11, 0.14)' : 'var(--surface-hover)',
                  color: simMarked.includes(currentIndex) ? '#b45309' : 'var(--text-primary)',
                  fontWeight: 600, cursor: 'pointer', fontSize: '0.88rem',
                }}
              >
                <Flag size={15} fill={simMarked.includes(currentIndex) ? '#f59e0b' : 'none'} />
                <span>{simMarked.includes(currentIndex) ? 'Marked' : 'Mark'}</span>
              </button>

              <button
                onClick={() => setShowNavigator(true)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.35rem',
                  padding: '0.6rem 0.9rem', borderRadius: 'var(--radius-full)',
                  border: '1px solid var(--border-color)',
                  background: 'var(--surface-hover)',
                  color: 'var(--text-primary)',
                  fontWeight: 600, cursor: 'pointer', fontSize: '0.88rem',
                }}
              >
                <LayoutGrid size={15} /> <span>Review</span>
              </button>
            </div>

            {currentIndex < sectionEnd - 1 ? (
              <button
                data-testid="sim-next-btn"
                onClick={handleNext}
                className="primary-btn"
                style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', margin: 0, padding: '0.6rem 1.15rem' }}
              >
                <span>Next</span> <ArrowRight size={18} />
              </button>
            ) : (
              <button
                data-testid="sim-submit-section-btn"
                onClick={() => setShowSubmitSectionConfirm(true)}
                className="primary-btn"
                style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', margin: 0, padding: '0.6rem 1.15rem', background: '#059669' }}
              >
                <CheckCircle2 size={18} /> <span>{simSectionIndex === simSections.length - 1 ? 'Submit Exam' : 'Submit Section'}</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <ResultBottomSheet
          isAnswered={selectedAnswer !== null}
          isCorrect={selectedAnswer === question.correctAnswer}
          isSimulatedMode={isSimulatedMode}
          explanation={question.explanation}
          correctAnswerText={question?.options?.[question?.correctAnswer] || ''}
          isPlayingAudio={isPlayingAudio}
          onToggleAudio={playAudio}
          onNext={handleNext}
          onPrev={handlePrev}
          currentIndex={currentIndex}
          isLastQuestion={currentIndex === topicQuestions.length - 1}
        />
      )}

      <div style={{ textAlign: 'center', marginTop: '2rem', marginBottom: '1rem', padding: '1rem', opacity: 0.85 }}>
        <p style={{ margin: '0 0 0.4rem 0', fontSize: '0.78rem', color: 'var(--text-secondary)', fontStyle: 'italic' }}>
          Educational study aid only • Explanations do not constitute medical or clinical dental advice.
        </p>
        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
          Found a mistake? Email our dental review board at <br />
          <a href={`mailto:inbdepreppro@gmail.com?subject=Question Error Report ID: ${question?.id}`} style={{ color: 'var(--accent-color)', fontWeight: 600, textDecoration: 'none' }}>inbdepreppro@gmail.com</a>
        </p>
      </div>

      {isSimulatedMode && showNavigator && currentSection && typeof document !== 'undefined' && createPortal(
        <div
          onClick={() => setShowNavigator(false)}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(6px)',
            zIndex: 9998, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem',
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            className="glass-panel"
            style={{ width: '100%', maxWidth: '640px', maxHeight: '85vh', display: 'flex', flexDirection: 'column', padding: '1.25rem', gap: '1rem', background: 'var(--surface-color)' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
              <div>
                <h3 style={{ margin: 0, color: 'var(--text-primary)' }}>{currentSection.blueprint.shortTitle} — Item Review</h3>
                <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }} translate="no">
                  Answered: {answeredInSectionCount}/{sectionLen} • Incomplete: {unansweredInSectionCount} • Marked: {markedInSectionCount}
                </p>
              </div>
              <button onClick={() => setShowNavigator(false)} style={{ background: 'var(--surface-hover)', border: 'none', borderRadius: '50%', padding: '0.45rem', cursor: 'pointer', color: 'var(--text-primary)' }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {(['all', 'incomplete', 'marked'] as NavFilter[]).map(f => (
                <button
                  key={f}
                  onClick={() => setNavFilter(f)}
                  style={{
                    padding: '0.4rem 0.85rem',
                    borderRadius: '999px',
                    border: navFilter === f ? '1px solid var(--accent-color)' : '1px solid var(--border-color)',
                    background: navFilter === f ? 'rgba(2, 132, 199, 0.12)' : 'var(--surface-hover)',
                    color: navFilter === f ? 'var(--accent-color)' : 'var(--text-primary)',
                    fontWeight: 600, fontSize: '0.82rem', cursor: 'pointer', textTransform: 'capitalize',
                  }}
                >
                  {f === 'all' ? `All (${sectionLen})` : f === 'incomplete' ? `Incomplete (${unansweredInSectionCount})` : `Marked (${markedInSectionCount})`}
                </button>
              ))}
            </div>

            <div style={{ overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(54px, 1fr))', gap: '0.45rem', padding: '0.25rem' }}>
              {Array.from({ length: sectionLen }, (_, offset) => {
                const absIdx = sectionStart + offset;
                const isAns = userAnswers[absIdx] !== undefined;
                const isMark = simMarked.includes(absIdx);
                const isCurr = absIdx === currentIndex;
                if (navFilter === 'incomplete' && isAns) return null;
                if (navFilter === 'marked' && !isMark) return null;

                return (
                  <button
                    key={absIdx}
                    onClick={() => handleJumpToExamIndex(absIdx)}
                    translate="no"
                    style={{
                      padding: '0.5rem 0.25rem',
                      borderRadius: 'var(--radius-sm)',
                      border: isCurr ? '2px solid var(--accent-color)' : isMark ? '1px solid #f59e0b' : '1px solid var(--border-color)',
                      background: isAns ? 'rgba(2, 132, 199, 0.14)' : 'var(--surface-color)',
                      color: 'var(--text-primary)',
                      fontWeight: isCurr ? 800 : 600,
                      fontSize: '0.82rem',
                      cursor: 'pointer',
                      position: 'relative',
                    }}
                  >
                    {offset + 1}
                    {isMark && <span style={{ color: '#f59e0b', marginLeft: '2px' }}>⚑</span>}
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.85rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Clock size={14} /> {formatTimer(timeLeft)} remaining
              </span>
              <button
                onClick={() => { setShowNavigator(false); setShowSubmitSectionConfirm(true); }}
                className="primary-btn"
                style={{ margin: 0, padding: '0.6rem 1.2rem', background: '#059669' }}
              >
                {simSectionIndex === simSections.length - 1 ? 'End & Submit Exam' : 'End & Submit Section'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      <PaywallModal
        isOpen={showPaywall}
        onClose={() => { setShowPaywall(false); if (isLockedForFreeUser) onBack(); }}
        feature={isSRSMode ? 'Daily Spaced Repetition' : isMistakesMode ? 'Weakness Drilling' : (topics.find(t => t.id === topicId)?.name || `all ${getTotalQuestionCount().toLocaleString()} questions`)}
      />

      <ConfirmModal
        isOpen={showSubmitSectionConfirm}
        title={simSectionIndex === simSections.length - 1 ? 'Submit Final INBDE Section?' : `Submit Section ${currentSection?.blueprint.sectionNumber ?? simSectionIndex + 1}?`}
        message={`Answered ${answeredInSectionCount} of ${sectionLen} items (${unansweredInSectionCount} unanswered, ${markedInSectionCount} marked). Once submitted, this section is locked and cannot be reopened. Unused time does not carry over.`}
        confirmLabel={simSectionIndex === simSections.length - 1 ? 'Submit Exam' : 'Submit Section'}
        confirmColor="#059669"
        onCancel={() => setShowSubmitSectionConfirm(false)}
        onConfirm={() => {
          setShowSubmitSectionConfirm(false);
          advanceAfterSection(topicQuestions, userAnswers, simSections, simSectionIndex, simMarked, simMode);
        }}
      />

      <ConfirmModal
        isOpen={showRestartConfirm}
        title={isSimulatedMode ? 'Start New Simulated Exam?' : 'Restart Topic Quiz?'}
        message={isSimulatedMode
          ? 'Are you sure you want to end this simulated exam and return to exam setup? Your current exam progress will be cleared.'
          : 'Are you sure you want to restart this topic from Question 1? Your best score on the Dashboard will be preserved.'}
        confirmLabel="Restart"
        confirmColor="#ef4444"
        onCancel={() => setShowRestartConfirm(false)}
        onConfirm={() => {
          setShowRestartConfirm(false);
          if (isSimulatedMode) {
            handleRestartMockExam();
          } else {
            handleRestartTopic();
          }
        }}
      />
    </div>
  );
}
