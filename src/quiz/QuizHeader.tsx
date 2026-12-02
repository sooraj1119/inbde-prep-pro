import React from 'react';
import { Clock, Shuffle, RefreshCw, Bookmark, BookmarkCheck, Flag, LayoutGrid } from 'lucide-react';
import { motion } from 'framer-motion';

interface QuizHeaderProps {
  topicName: string;
  isSimulatedMode: boolean;
  isSRSMode: boolean;
  isFlaggedMode: boolean;
  timeLeft: number;
  isShuffled: boolean;
  onToggleShuffle: () => void;
  onRestartMockExam: () => void;
  onRestartTopic?: () => void;
  isFlagged: boolean;
  onToggleFlag: () => void;
  currentIndex: number;
  totalQuestions: number;
  progressPercentage: number;
  formatTime: (seconds: number) => string;
  sectionShortTitle?: string;
  sectionQuestionIndex?: number;
  sectionQuestionCount?: number;
  isMarkedForReview?: boolean;
  onToggleMarkForReview?: () => void;
  onOpenNavigator?: () => void;
  answeredInSectionCount?: number;
  markedInSectionCount?: number;
}

export function QuizHeader({
  topicName,
  isSimulatedMode,
  isSRSMode,
  isFlaggedMode,
  timeLeft,
  isShuffled,
  onToggleShuffle,
  onRestartMockExam,
  onRestartTopic,
  isFlagged,
  onToggleFlag,
  currentIndex,
  totalQuestions,
  progressPercentage,
  formatTime,
  sectionShortTitle,
  sectionQuestionIndex,
  sectionQuestionCount,
  isMarkedForReview = false,
  onToggleMarkForReview,
  onOpenNavigator,
  answeredInSectionCount,
  markedInSectionCount = 0
}: QuizHeaderProps) {
  const isLowTime = isSimulatedMode && timeLeft <= 300;
  const displayItemNumber = isSimulatedMode && sectionQuestionIndex !== undefined
    ? sectionQuestionIndex + 1
    : currentIndex + 1;
  const displayTotal = isSimulatedMode && sectionQuestionCount !== undefined
    ? sectionQuestionCount
    : totalQuestions;

  return (
    <>
      <div style={{ width: '100%', height: '6px', background: 'var(--border-color)', borderRadius: '3px', marginBottom: 'clamp(0.75rem, 3vw, 1.5rem)', overflow: 'hidden' }}>
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${progressPercentage}%` }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          style={{ height: '100%', background: isSimulatedMode ? '#3b82f6' : isSRSMode ? '#f59e0b' : 'var(--accent-color)', borderRadius: '3px' }}
        />
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'clamp(0.75rem, 3vw, 1.5rem)', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <h2 style={{ color: 'var(--text-primary)', margin: 0, fontSize: 'clamp(1.1rem, 4.5vw, 1.45rem)', fontWeight: 700 }}>
            {isSimulatedMode && sectionShortTitle ? sectionShortTitle : topicName}
          </h2>
          {isSimulatedMode && (
            <div
              data-testid="exam-section-timer"
              translate="no"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                background: isLowTime ? 'rgba(239, 68, 68, 0.16)' : 'rgba(2, 132, 199, 0.12)',
                color: isLowTime ? 'var(--error-color)' : 'var(--accent-color)',
                padding: '0.35rem 0.75rem',
                borderRadius: 'var(--radius-sm)',
                fontWeight: 700,
                fontVariantNumeric: 'tabular-nums'
              }}
            >
              <Clock size={16} /> {formatTime(timeLeft)}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          {!isSimulatedMode && !isFlaggedMode && !isSRSMode && (
            <button
              onClick={onToggleShuffle}
              title={isShuffled ? 'Shuffled - click to restore order' : 'Shuffle questions'}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.4rem',
                color: isShuffled ? 'var(--accent-color)' : 'var(--text-secondary)',
                background: isShuffled ? 'rgba(2,132,199,0.1)' : 'transparent',
                border: 'none', cursor: 'pointer', padding: '0.4rem 0.6rem',
                borderRadius: 'var(--radius-sm)', transition: 'all 0.2s', fontWeight: 600
              }}
            >
              <Shuffle size={16} />
              <span style={{ fontSize: '0.85rem' }}>{isShuffled ? 'On' : 'Shuffle'}</span>
            </button>
          )}

          {isSimulatedMode && onToggleMarkForReview && (
            <button
              data-testid="mark-review-button"
              onClick={onToggleMarkForReview}
              title="Mark item for review before submitting section"
              style={{
                display: 'flex', alignItems: 'center', gap: '0.35rem',
                color: isMarkedForReview ? '#b45309' : 'var(--text-secondary)',
                background: isMarkedForReview ? 'rgba(245, 158, 11, 0.16)' : 'var(--surface-hover)',
                border: isMarkedForReview ? '1px solid rgba(245, 158, 11, 0.45)' : '1px solid var(--border-color)',
                cursor: 'pointer', padding: '0.38rem 0.7rem', borderRadius: '20px', fontWeight: 600, fontSize: '0.82rem'
              }}
            >
              <Flag size={15} fill={isMarkedForReview ? '#f59e0b' : 'none'} />
              <span>{isMarkedForReview ? 'Marked' : 'Mark'}</span>
            </button>
          )}

          {isSimulatedMode && onOpenNavigator && (
            <button
              data-testid="open-navigator-button"
              onClick={onOpenNavigator}
              title="Open section item navigator"
              style={{
                display: 'flex', alignItems: 'center', gap: '0.4rem',
                color: 'var(--text-primary)', background: 'var(--surface-hover)',
                border: '1px solid var(--border-color)', cursor: 'pointer',
                padding: '0.38rem 0.75rem', borderRadius: '20px', fontWeight: 600, fontSize: '0.82rem'
              }}
            >
              <LayoutGrid size={15} />
              <span translate="no">
                {answeredInSectionCount ?? 0}/{displayTotal}
                {markedInSectionCount > 0 ? ` (${markedInSectionCount}⚑)` : ''}
              </span>
            </button>
          )}

          {isSimulatedMode ? (
            <button
              onClick={onRestartMockExam}
              title="End & reset exam"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--error-color)', background: 'rgba(239, 68, 68, 0.1)', border: 'none', cursor: 'pointer', padding: '0.4rem 0.75rem', borderRadius: '20px', fontWeight: 600, fontSize: '0.82rem' }}
            >
              <RefreshCw size={15} /> <span className="desktop-only">New Exam</span>
            </button>
          ) : (!isFlaggedMode && !isSRSMode && onRestartTopic && (
            <button
              onClick={onRestartTopic}
              title="Restart from Question 1"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--text-secondary)', background: 'var(--surface-hover)', border: 'none', cursor: 'pointer', padding: '0.4rem 0.8rem', borderRadius: '20px', fontWeight: 600, fontSize: '0.85rem' }}
            >
              <RefreshCw size={15} /> <span className="desktop-only">Restart</span>
            </button>
          ))}

          {!isSimulatedMode && (
            <button
              onClick={onToggleFlag}
              style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: isFlagged ? '#eab308' : 'var(--text-secondary)', background: 'none', border: 'none', cursor: 'pointer', padding: '0.4rem', margin: '0 -0.4rem' }}
            >
              {isFlagged ? <BookmarkCheck fill="#eab308" size={20} /> : <Bookmark size={20} />}
              <span className="desktop-only" style={{ fontWeight: 600 }}>{isFlagged ? 'Flagged' : 'Flag'}</span>
            </button>
          )}

          <div translate="no" style={{ background: 'var(--surface-hover)', padding: '0.4rem 0.85rem', borderRadius: 'var(--radius-full)', fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-primary)', border: '1px solid var(--border-color)' }}>
            Item {displayItemNumber} / {displayTotal}
          </div>
        </div>
      </div>
    </>
  );
}
