import { getTotalQuestionCount } from './lib/questionsStore';
import React, { useState, useEffect } from 'react';
import { Trophy, RefreshCw, Star, BarChart2, Crown, ShieldCheck, CheckCircle2, AlertCircle, BookOpen, Flag } from 'lucide-react';
import { motion } from 'framer-motion';
import { topics } from './lib/data';
import { usePremiumStatus } from './lib/storage';
import { PaywallModal } from './PaywallModal';
import { INBDE_PASSING_SCALED_SCORE, type InbdeExamReviewData } from './lib/inbdeExam';

interface Props {
  score: number;
  total: number;
  onRestart: () => void;
  breakdown?: Record<string, { correct: number; total: number }> | null;
  examReviewData?: InbdeExamReviewData | null;
}

type ReviewFilter = 'all' | 'incorrect' | 'unanswered' | 'marked';

export function Results({ score, total, onRestart, breakdown, examReviewData }: Props) {
  const isPremium = usePremiumStatus();
  const [showPaywall, setShowPaywall] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('incorrect');
  const [reviewPage, setReviewPage] = useState(0);

  useEffect(() => {
    if (!isPremium) {
      const t = setTimeout(() => setShowPaywall(true), 1200);
      return () => clearTimeout(t);
    }
  }, [isPremium]);

  const percentage = total > 0 ? Math.round((score / total) * 100) : 0;
  const evalData = examReviewData?.evaluation;

  let message = '';
  if (evalData) {
    message = evalData.passed
      ? `Meets/exceeds the INBDE ${INBDE_PASSING_SCALED_SCORE} passing standard benchmark. Review any missed or marked items below.`
      : `Below the ${INBDE_PASSING_SCALED_SCORE} INBDE scaled benchmark. Focus on lower-scoring sections and subjects below.`;
  } else if (percentage >= 90) {
    message = 'Exceptional work! You are more than ready.';
  } else if (percentage >= 70) {
    message = 'Great job! Keep reviewing to lock it in.';
  } else {
    message = 'Good effort! Review the explanations and try again.';
  }

  const breakdownData = breakdown
    ? Object.keys(breakdown).map(topicId => {
        const t = topics.find(t => t.id === topicId);
        const name = t ? t.name : topicId;
        const b = breakdown[topicId];
        return {
          id: topicId,
          name,
          correct: b.correct,
          total: b.total,
          score: b.total > 0 ? Math.round((b.correct / b.total) * 100) : 0,
        };
      }).sort((a, b) => b.score - a.score)
    : [];

  const markedSet = new Set(examReviewData?.markedIndices || []);
  const allReviewItems = examReviewData
    ? examReviewData.questions.map((q, idx) => {
        const picked = examReviewData.userAnswers[idx];
        const isCorrect = picked !== undefined && picked === q.correctAnswer;
        const isUnanswered = picked === undefined;
        const isMarked = markedSet.has(idx);
        return { q, idx, picked, isCorrect, isUnanswered, isMarked };
      })
    : [];

  const filteredReviewItems = allReviewItems.filter(item => {
    if (reviewFilter === 'incorrect') return !item.isCorrect;
    if (reviewFilter === 'unanswered') return item.isUnanswered;
    if (reviewFilter === 'marked') return item.isMarked;
    return true;
  });

  const pageSize = 20;
  const totalPages = Math.max(1, Math.ceil(filteredReviewItems.length / pageSize));
  const pagedReviewItems = filteredReviewItems.slice(reviewPage * pageSize, (reviewPage + 1) * pageSize);

  return (
    <div style={{ maxWidth: '840px', margin: '1rem auto 2rem', textAlign: 'center', padding: '0 0.75rem' }}>
      <motion.div
        className="glass-panel"
        style={{
          padding: 'clamp(1.5rem, 4vw, 2.5rem) clamp(1rem, 3vw, 1.75rem)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '1.5rem',
          background: 'var(--surface-color)',
        }}
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <motion.div
          style={{
            background: evalData
              ? (evalData.passed ? 'rgba(16, 185, 129, 0.14)' : 'rgba(239, 68, 68, 0.14)')
              : 'rgba(56, 189, 248, 0.1)',
            padding: '1.25rem',
            borderRadius: '50%',
            color: evalData
              ? (evalData.passed ? '#10b981' : '#ef4444')
              : 'var(--accent-color)',
          }}
          initial={{ scale: 0, rotate: -180 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', damping: 15, delay: 0.2 }}
        >
          {evalData ? <ShieldCheck size={44} /> : (percentage >= 70 ? <Trophy size={44} /> : <Star size={44} />)}
        </motion.div>

        <div>
          <h2 style={{ fontSize: 'clamp(1.5rem, 5vw, 2rem)', marginBottom: '0.4rem', color: 'var(--text-primary)' }}>
            {evalData ? 'INBDE Simulated Score Report' : 'Quiz Complete!'}
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: 'clamp(0.95rem, 3vw, 1.05rem)', maxWidth: '580px', margin: '0 auto' }}>
            {message}
          </p>
        </div>

        {evalData ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem', width: '100%' }}>
            <div style={{ background: 'var(--surface-hover)', padding: '1.25rem 1rem', borderRadius: 'var(--radius-lg)', border: `2px solid ${evalData.passed ? '#10b981' : '#ef4444'}` }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-secondary)' }}>
                Practice Outcome
              </div>
              <div style={{ fontSize: '1.85rem', fontWeight: 800, color: evalData.passed ? '#10b981' : '#ef4444', marginTop: '0.25rem' }}>
                {evalData.passed ? 'PASS' : 'NEEDS REVIEW'}
              </div>
              <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }} translate="no">
                Est. Scaled Score: <strong>{evalData.scaledScore}</strong> / 99 (Pass: {INBDE_PASSING_SCALED_SCORE})
              </div>
            </div>

            <div style={{ background: 'var(--surface-hover)', padding: '1.25rem 1rem', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-secondary)' }}>
                Raw Accuracy
              </div>
              <div style={{ fontSize: '2.25rem', fontWeight: 800, color: 'var(--accent-color)', lineHeight: 1.1, marginTop: '0.25rem' }} translate="no">
                {evalData.rawPercent}%
              </div>
              <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }} translate="no">
                {evalData.correct} / {evalData.total} correct ({evalData.answered} answered)
              </div>
            </div>
          </div>
        ) : (
          <div style={{ background: 'var(--surface-color)', padding: '1.5rem 1rem', borderRadius: 'var(--radius-lg)', width: '100%', maxWidth: '380px', border: '1px solid var(--border-color)' }}>
            <div style={{ fontSize: 'clamp(2.75rem, 8vw, 3.5rem)', fontWeight: '800', color: 'var(--accent-color)', lineHeight: '1', letterSpacing: '-0.05em' }}>
              <span translate="no">{percentage}</span>%
            </div>
            <div style={{ color: 'var(--text-secondary)', marginTop: '0.5rem', fontSize: '1rem', fontWeight: 500 }}>
              <span translate="no">{score}</span> out of <span translate="no">{total}</span> correct
            </div>
          </div>
        )}

        {evalData && (
          <p style={{ margin: '-0.5rem 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)', fontStyle: 'italic' }}>
            Note: Official JCNDE INBDE reports Pass/Fail at a scaled score of 75; scaled scores shown here are practice estimates.
          </p>
        )}

        {evalData && evalData.sectionResults.length > 0 && (
          <div style={{ width: '100%', background: 'var(--surface-color)', padding: 'clamp(1rem, 3vw, 1.5rem)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-color)', textAlign: 'left' }}>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', justifyContent: 'center', marginBottom: '1rem', color: 'var(--text-primary)', fontSize: '1.05rem' }}>
              <ShieldCheck size={19} color="var(--accent-color)" /> Section-by-Section Performance
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
              {evalData.sectionResults.map(sec => (
                <div key={sec.sectionNumber} style={{ padding: '0.85rem', borderRadius: 'var(--radius-md)', background: 'var(--surface-hover)', border: '1px solid var(--border-color)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem', gap: '0.5rem' }}>
                    <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-primary)' }}>{sec.shortTitle}</span>
                    <span translate="no" style={{ fontWeight: 700, fontSize: '0.82rem', color: sec.percent >= 70 ? '#10b981' : '#ef4444' }}>{sec.percent}%</span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }} translate="no">
                    {sec.correct}/{sec.total} correct • {sec.itemType === 'case' ? 'Case-Based' : 'Standalone'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {breakdownData.length > 0 && (
          <div style={{
            width: '100%',
            marginTop: '0.5rem',
            background: 'var(--surface-color)',
            padding: 'clamp(1rem, 3vw, 1.5rem)',
            borderRadius: 'var(--radius-lg)',
            border: '1px solid var(--border-color)',
            textAlign: 'left',
          }}>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', justifyContent: 'center', marginBottom: '1.25rem', color: 'var(--text-primary)', fontSize: '1.1rem' }}>
              <BarChart2 size={20} color="var(--accent-color)" /> Subject Breakdown
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', width: '100%' }}>
              {breakdownData.map((item) => {
                const isHigh = item.score >= 75;
                const isMid = item.score >= 50;
                const badgeColor = isHigh ? '#10b981' : isMid ? 'var(--accent-color)' : '#ef4444';
                const badgeBg = isHigh ? 'rgba(16, 185, 129, 0.1)' : isMid ? 'rgba(56, 189, 248, 0.1)' : 'rgba(239, 68, 68, 0.1)';
                const barGradient = isHigh
                  ? 'linear-gradient(90deg, #10b981, #059669)'
                  : isMid
                  ? 'linear-gradient(90deg, var(--accent-color), #0284c7)'
                  : 'linear-gradient(90deg, #f87171, #ef4444)';

                return (
                  <div key={item.id} style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: 'clamp(0.82rem, 2.8vw, 0.92rem)' }}>
                        {item.name}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                          <span translate="no">{item.correct}</span>/<span translate="no">{item.total}</span>
                        </span>
                        <span style={{
                          fontSize: '0.8rem',
                          fontWeight: 700,
                          color: badgeColor,
                          background: badgeBg,
                          padding: '0.15rem 0.45rem',
                          borderRadius: '4px',
                        }}>
                          <span translate="no">{item.score}</span>%
                        </span>
                      </div>
                    </div>

                    <div style={{ width: '100%', height: '6px', background: 'var(--border-color)', borderRadius: '999px', overflow: 'hidden' }}>
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${item.score}%` }}
                        transition={{ duration: 0.8, ease: 'easeOut' }}
                        style={{
                          height: '100%',
                          background: barGradient,
                          borderRadius: '999px',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {examReviewData && (
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <button
              data-testid="toggle-exam-review-btn"
              onClick={() => { setShowReview(r => !r); setReviewPage(0); }}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
                width: '100%', maxWidth: '380px', margin: '0 auto', padding: '0.9rem 1.25rem',
                borderRadius: 'var(--radius-full)', border: '1px solid var(--accent-color)',
                background: 'rgba(2, 132, 199, 0.1)', color: 'var(--accent-color)',
                fontWeight: 700, fontSize: '1rem', cursor: 'pointer',
              }}
            >
              <BookOpen size={18} />
              <span>{showReview ? 'Hide Question Review' : `Review Questions & Rationales (${allReviewItems.length})`}</span>
            </button>

            {showReview && (
              <div style={{ textAlign: 'left', background: 'var(--surface-hover)', padding: '1rem', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {([
                    { key: 'incorrect', label: `Incorrect / Missed (${allReviewItems.filter(i => !i.isCorrect).length})` },
                    { key: 'unanswered', label: `Unanswered (${allReviewItems.filter(i => i.isUnanswered).length})` },
                    { key: 'marked', label: `Marked (${allReviewItems.filter(i => i.isMarked).length})` },
                    { key: 'all', label: `All (${allReviewItems.length})` },
                  ] as { key: ReviewFilter; label: string }[]).map(tab => (
                    <button
                      key={tab.key}
                      onClick={() => { setReviewFilter(tab.key); setReviewPage(0); }}
                      style={{
                        padding: '0.45rem 0.85rem', borderRadius: '999px',
                        border: reviewFilter === tab.key ? '1px solid var(--accent-color)' : '1px solid var(--border-color)',
                        background: reviewFilter === tab.key ? 'var(--accent-color)' : 'var(--surface-color)',
                        color: reviewFilter === tab.key ? '#fff' : 'var(--text-primary)',
                        fontWeight: 600, fontSize: '0.82rem', cursor: 'pointer',
                      }}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {pagedReviewItems.length === 0 ? (
                  <p style={{ margin: '1rem 0', textAlign: 'center', color: 'var(--text-secondary)' }}>
                    No items match this filter.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                    {pagedReviewItems.map(({ q, idx, picked, isCorrect, isUnanswered, isMarked }) => (
                      <div key={idx} style={{ background: 'var(--surface-color)', padding: '1rem', borderRadius: 'var(--radius-md)', border: `1px solid ${isCorrect ? 'rgba(16,185,129,0.4)' : 'rgba(239,68,68,0.4)'}` }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
                          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }} translate="no">
                            Item #{idx + 1} • {topics.find(t => t.id === q.topicId)?.name || q.topicId}
                          </span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            {isMarked && <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#b45309', display: 'inline-flex', alignItems: 'center', gap: '3px' }}><Flag size={12} fill="#f59e0b" /> Marked</span>}
                            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: isCorrect ? '#10b981' : '#ef4444', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              {isCorrect ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                              {isCorrect ? 'Correct' : isUnanswered ? 'Unanswered' : 'Incorrect'}
                            </span>
                          </div>
                        </div>

                        <p style={{ margin: '0 0 0.65rem', fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.92rem', lineHeight: 1.45 }}>
                          {q.question}
                        </p>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', marginBottom: '0.65rem', fontSize: '0.84rem' }}>
                          <div>
                            <strong style={{ color: isCorrect ? '#10b981' : '#ef4444' }}>Your Answer: </strong>
                            <span style={{ color: 'var(--text-primary)' }}>
                              {picked !== undefined ? `${String.fromCharCode(65 + picked)}. ${q.options?.[picked] || ''}` : 'None selected'}
                            </span>
                          </div>
                          {!isCorrect && (
                            <div>
                              <strong style={{ color: '#10b981' }}>Correct Answer: </strong>
                              <span style={{ color: 'var(--text-primary)' }}>
                                {`${String.fromCharCode(65 + q.correctAnswer)}. ${q.options?.[q.correctAnswer] || ''}`}
                              </span>
                            </div>
                          )}
                        </div>

                        {q.explanation && (
                          <div style={{ background: 'var(--surface-hover)', padding: '0.75rem', borderRadius: 'var(--radius-sm)', fontSize: '0.83rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                            <strong style={{ color: 'var(--text-primary)' }}>Rationale: </strong>
                            {q.explanation}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {totalPages > 1 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', paddingTop: '0.5rem' }}>
                    <button
                      disabled={reviewPage === 0}
                      onClick={() => setReviewPage(p => Math.max(0, p - 1))}
                      style={{ padding: '0.45rem 0.9rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', background: 'var(--surface-color)', color: 'var(--text-primary)', cursor: reviewPage === 0 ? 'not-allowed' : 'pointer', opacity: reviewPage === 0 ? 0.5 : 1 }}
                    >
                      Prev Page
                    </button>
                    <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }} translate="no">
                      Page {reviewPage + 1} of {totalPages}
                    </span>
                    <button
                      disabled={reviewPage >= totalPages - 1}
                      onClick={() => setReviewPage(p => Math.min(totalPages - 1, p + 1))}
                      style={{ padding: '0.45rem 0.9rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', background: 'var(--surface-color)', color: 'var(--text-primary)', cursor: reviewPage >= totalPages - 1 ? 'not-allowed' : 'pointer', opacity: reviewPage >= totalPages - 1 ? 0.5 : 1 }}
                    >
                      Next Page
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <motion.button
          onClick={onRestart}
          className="primary-btn"
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', width: '100%', maxWidth: '380px', justifyContent: 'center', fontSize: '1.1rem', padding: '1rem', marginTop: '0.5rem' }}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
        >
          <RefreshCw size={20} /> {evalData ? 'Back to Study Hub' : 'Choose Another Topic'}
        </motion.button>

        {!isPremium && (
          <div
            onClick={() => setShowPaywall(true)}
            style={{
              marginTop: '1.5rem', padding: '1.5rem 1rem', borderRadius: 'var(--radius-lg)',
              background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.1) 0%, rgba(5, 150, 105, 0.1) 100%)',
              border: '1px dashed var(--success-color)', cursor: 'pointer', width: '100%', maxWidth: '380px',
            }}
          >
            <Crown size={30} color="#10b981" style={{ marginBottom: '0.75rem' }} />
            <h3 style={{ margin: '0 0 0.5rem', color: 'var(--text-primary)', fontSize: '1.1rem' }}>Want more questions?</h3>
            <p style={{ margin: '0 0 1.25rem', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              You have completed the free preview. Unlock all {getTotalQuestionCount().toLocaleString()} questions and full simulated exams to maximize your score.
            </p>
            <button className="primary-btn" style={{ background: 'var(--success-color)', width: '100%' }}>
              Upgrade to Pro
            </button>
          </div>
        )}

        <PaywallModal isOpen={showPaywall} onClose={() => setShowPaywall(false)} feature={`all ${getTotalQuestionCount().toLocaleString()} questions`} />
      </motion.div>
    </div>
  );
}
