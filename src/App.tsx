/* eslint-disable react-hooks/set-state-in-effect */
import React, { useState, useEffect, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { SplashScreen } from '@capacitor/splash-screen';
import splashImg from './assets/splash.png';

const TopicSelection = React.lazy(() => import('./TopicSelection').then(m => ({ default: m.TopicSelection })));




const Quiz = React.lazy(() => import('./Quiz').then(m => ({ default: m.Quiz })));

const Results = React.lazy(() => import('./Results').then(m => ({ default: m.Results })));

const Dashboard = React.lazy(() => import('./Dashboard').then(m => ({ default: m.Dashboard })));

const SearchComponent = React.lazy(() => import('./Search').then(m => ({ default: m.Search })));
const MistakesList = React.lazy(() => import('./MistakesList').then(m => ({ default: m.MistakesList })));

import { Stethoscope, LayoutDashboard, LibraryBig, Search, AlertTriangle, ShieldCheck, Moon, Sun, Flame, ChevronDown } from 'lucide-react';

import { AnimatePresence, motion } from 'framer-motion';

import { topics } from './lib/data';
import type { InbdeExamReviewData } from './lib/inbdeExam';
import { hasAcceptedDisclaimer, acceptDisclaimer, logDailyVisit, usePremiumStatus } from './lib/storage';
import { PaywallModal } from './PaywallModal';
import { PrivacyPolicyModal, TermsOfUseModal, MedicalDisclaimerModal } from './LegalModals';
import { ConfirmModal } from './ConfirmModal';
import { Lock } from 'lucide-react';



const ToothStencil = ({ style, className = '' }: { style: React.CSSProperties, className?: string }) => (

  <svg 

    xmlns="http://www.w3.org/2000/svg" 

    viewBox="0 0 24 24" 

    fill="none" 

    stroke="var(--text-primary)" 

    strokeWidth="1.5" 

    strokeLinecap="round" 

    strokeLinejoin="round" 

    className={`stencil-icon ${className}`}

    style={{ ...style, position: 'fixed', pointerEvents: 'none', zIndex: 0, opacity: 0.04 }}

  >

    <path d="M7.4 3C5.5 3 4 4.8 4 7c0 4.1 2 6.6 2 10 0 1.9 1.1 4 2.5 4s2.5-1.9 2.5-3.8v-2.3c0-.6 1-.6 1 0v2.3c0 1.9 1.1 4 2.5 4s2.5-2.1 2.5-4c0-3.4 2-5.9 2-10 0-2.2-1.5-4-3.4-4-1.7 0-2.8 1.4-2.2 2 .6.6 0 2.2-2.2 2.2-2.3 0-2.8-1.7-2.2-2.3.6-.6-.5-2-2.2-2z"/>

  </svg>

);



import { loadAllQuestions } from './lib/questionsStore';



function App() {

  
  const isPremium = usePremiumStatus();
  const [showPaywall, setShowPaywall] = useState(false);
  
  
  const [questionsLoaded, setQuestionsLoaded] = useState(false);

  const [activeTab, setActiveTab] = useState<'practice' | 'dashboard' | 'search'>('practice');

  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);

  const [quizFinished, setQuizFinished] = useState(false);

  const [score, setScore] = useState(0);

  const [totalQuestions, setTotalQuestions] = useState(0);

  const [quizBreakdown, setQuizBreakdown] = useState<Record<string, { correct: number; total: number }> | null>(null);
  const [examReviewData, setExamReviewData] = useState<InbdeExamReviewData | null>(null);

  

  const [showDisclaimer, setShowDisclaimer] = useState(false);
  const [showPrivacyPolicy, setShowPrivacyPolicy] = useState(false);
  const [showTermsOfUse, setShowTermsOfUse] = useState(false);
  const [showLegalDisclaimer, setShowLegalDisclaimer] = useState(false);

  const [darkMode, setDarkMode] = useState(() => {
    const stored = localStorage.getItem('inbde_theme');
    if (stored) return stored === 'dark';
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  const [streak, setStreak] = useState(0);
  const [confirmNav, setConfirmNav] = useState<(() => void) | null>(null);

  


  useEffect(() => {
    const listener = CapacitorApp.addListener('backButton', () => {
      // 1. Close Modals first
      if (showPaywall) { setShowPaywall(false); return; }
      if (showDisclaimer) { return; }
      if (confirmNav) { setConfirmNav(null); return; }
      // 2. Handle active quiz state (confirm before abandoning)
      if (selectedTopic && !quizFinished && selectedTopic !== 'mistakes_list') {
        setConfirmNav(() => () => { setSelectedTopic(null); });
        return;
      }
      if (selectedTopic === 'mistakes_list') {
        setSelectedTopic(null);
        return;
      }
      // 3. Handle quiz results state
      if (quizFinished) {
        setQuizFinished(false);
        setSelectedTopic(null);
        return;
      }
      // 4. Handle tab navigation
      if (activeTab !== 'practice') {
        setActiveTab('practice');
        return;
      }
      // 5. If on practice tab and no topic selected, exit app
      CapacitorApp.exitApp();
    });
    return () => { listener.then(l => l.remove()); };
  }, [showPaywall, showDisclaimer, quizFinished, selectedTopic, activeTab, confirmNav]);



  const [isFrench] = useState(() => document.cookie.includes('googtrans=/en/fr'));



  useEffect(() => {
    // If we just reloaded due to a language switch, re-fire premium status
    // so usePremiumStatus() re-reads localStorage and avoids a stale free-user state
    loadAllQuestions()
      .then(() => {
        setQuestionsLoaded(true);
        if (Capacitor.isNativePlatform()) {
          SplashScreen.hide();
        }
      })
      .catch(e => {
        console.error('Failed to load questions:', e);
        setQuestionsLoaded(true);
        if (Capacitor.isNativePlatform()) {
          SplashScreen.hide();
        }
      });

  }, []);





  const toggleLanguage = () => {
    if (isFrench) {
      document.cookie = 'googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
      document.cookie = 'googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=' + window.location.hostname;
    } else {
      document.cookie = 'googtrans=/en/fr; path=/';
    }
    sessionStorage.setItem('inbde_lang_toggled', 'true');
    window.location.reload();
  };



  useEffect(() => {
    // If we just reloaded due to an in-app language switch, preserve disclaimer acceptance
    const isLangToggle = typeof sessionStorage !== 'undefined' && sessionStorage.getItem('inbde_lang_toggled') === 'true';
    if (isLangToggle) {
      sessionStorage.removeItem('inbde_lang_toggled');
      acceptDisclaimer();
      setStreak(logDailyVisit());
      return;
    }

    if (!hasAcceptedDisclaimer()) {
      setShowDisclaimer(true);
    } else {
      setStreak(logDailyVisit());
    }
  }, []);

  useEffect(() => {
    const handleBeforeUnload = () => {
      // Clear session disclaimer on reload/close so next app open/reload shows disclaimer,
      // unless we are performing an internal language switch.
      if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('inbde_lang_toggled') !== 'true') {
        sessionStorage.removeItem('inbde_prep_disclaimer_session_accepted');
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, []);



  useEffect(() => {

    if (darkMode) {

      document.documentElement.classList.add('dark');

      localStorage.setItem('inbde_theme', 'dark');

    } else {

      document.documentElement.classList.remove('dark');

      localStorage.setItem('inbde_theme', 'light');

    }

  }, [darkMode]);



  const handleAcceptDisclaimer = () => {

    acceptDisclaimer();

    setShowDisclaimer(false);

    setStreak(logDailyVisit());

  };



  const handleTopicSelect = (topicId: string) => {
    const isTopicPremium = topics.find(t => t.id === topicId)?.isPremiumOnly;
    const isSpecialPro = topicId === 'srs_review' || topicId === 'mistakes' || topicId === 'mistakes_list';
    if (!isPremium && (isTopicPremium || isSpecialPro)) {
      setShowPaywall(true);
      return;
    }

    setSelectedTopic(topicId);
    setQuizFinished(false);
    setActiveTab('practice');
  };



  const handleQuizFinish = (finalScore: number, total: number, breakdown?: Record<string, { correct: number; total: number }>, reviewData?: InbdeExamReviewData) => {
    setScore(finalScore);
    setTotalQuestions(total);
    setQuizBreakdown(breakdown || null);
    setExamReviewData(reviewData || null);
    setQuizFinished(true);
  };



  const confirmNavigation = (onConfirm: () => void) => {
    if (activeTab === 'practice' && selectedTopic && !quizFinished && selectedTopic !== 'mistakes_list') {
      setConfirmNav(() => onConfirm);
    } else {
      onConfirm();
    }
  };

  const resetState = () => {
    setSelectedTopic(null);
    setQuizFinished(false);
    setExamReviewData(null);
    setScore(0);

    setTotalQuestions(0);

  };



      if (!questionsLoaded) {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh', backgroundColor: darkMode ? '#0f172a' : '#ffffff' }}>
          <img src={splashImg} alt="Dental Prep Pro: for INBDE" style={{ width: '100%', maxWidth: '400px', objectFit: 'contain', padding: '1.5rem', animation: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite' }} />
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: '1rem' }}>
            <div style={{ width: '30px', height: '30px', border: '3px solid rgba(2, 132, 199, 0.2)', borderTop: '3px solid #0f172a', borderRadius: '50%', animation: 'spin 1s linear infinite' }}></div>
            <style>{`
              @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
              @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.8; } }
            `}</style>
            <p style={{ color: '#64748b', fontSize: '0.85rem', marginTop: '1rem', fontWeight: 600, letterSpacing: '0.05em' }}>LOADING...</p>
          </div>
        </div>
      );
    }



  return (

    <div className="min-h-screen" style={{ position: 'relative', overflow: 'hidden' }}>

      <div style={{ position: 'fixed', bottom: '-200px', right: '-150px', opacity: 0.03, pointerEvents: 'none', zIndex: 0 }}>

        <Stethoscope size={800} color="var(--text-primary)" strokeWidth={0.5} />

      </div>

      

      {/* Scattered Tooth Stencils */}

      <ToothStencil style={{ top: '10%', left: '5%', width: '120px' }} />

      <ToothStencil className="desktop-only" style={{ top: '40%', right: '8%', width: '80px', transform: 'rotate(15deg)' }} />

      <ToothStencil className="desktop-only" style={{ bottom: '15%', left: '12%', width: '150px', transform: 'rotate(-20deg)' }} />

      <ToothStencil style={{ top: '70%', right: '-5%', width: '90px', transform: 'rotate(-15deg)' }} />




      

            <PaywallModal isOpen={showPaywall} onClose={() => setShowPaywall(false)} feature="Pro Features" />




      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {showDisclaimer && (
            <div
              style={{
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                background: 'rgba(0,0,0,0.65)',
                backdropFilter: 'blur(8px)',
                WebkitBackdropFilter: 'blur(8px)',
                zIndex: 10000,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '1rem',
              }}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.92, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.92, y: 15 }}
                className="glass-panel"
                style={{
                  maxWidth: '560px',
                  width: '100%',
                  maxHeight: '90vh',
                  overflowY: 'auto',
                  padding: '1.5rem',
                  background: 'var(--surface-color)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '20px',
                  boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: '#eab308', marginBottom: '0.75rem' }}>
                  <AlertTriangle size={26} style={{ flexShrink: 0 }} />
                  <h2 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1.25rem', fontWeight: 700 }}>Educational &amp; Medical Disclaimer</h2>
                </div>

                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.45rem',
                  padding: '0.45rem 0.8rem',
                  background: 'rgba(2, 132, 199, 0.08)',
                  borderRadius: '10px',
                  color: 'var(--accent-color, #0284c7)',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  marginBottom: '1rem',
                  border: '1px solid rgba(2, 132, 199, 0.15)'
                }}>
                  <motion.div
                    animate={{ y: [0, 3, 0] }}
                    transition={{ repeat: Infinity, duration: 1.5, ease: 'easeInOut' }}
                    style={{ display: 'flex', alignItems: 'center' }}
                  >
                    <ChevronDown size={15} />
                  </motion.div>
                  <span>Scroll down to read all 6 sections</span>
                </div>

                <div style={{ color: 'var(--text-secondary)', lineHeight: 1.5, fontSize: '0.85rem', marginBottom: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  <p>
                    <strong>1. For Educational Exam Preparation Only (No Clinical Advice):</strong> This application is strictly an independent educational study aid designed exclusively for candidates preparing for the Integrated National Board Dental Examination (INBDE). It does not provide medical, dental, diagnostic, surgical, or clinical advice. <strong>Strictly prohibited for real-world patient care, triage, or clinical decision-making.</strong>
                  </p>
                  <p>
                    <strong>2. Artificial Intelligence Notice &amp; Duty to Verify:</strong> Practice questions, clinical rationales, and explanations are synthesized using Artificial Intelligence (AI) and simulated case models. <strong>AI models can make errors, miscalculate dosages, or hallucinate facts.</strong> You agree to independently verify all clinical concepts, drug dosages, and guidelines against standard dental reference textbooks (e.g., Malamed, Neville, Little &amp; Falace).
                  </p>
                  <p>
                    <strong>3. No Guarantee of Examination Results or Licensure:</strong> The developers make no warranty or guarantee, express or implied, that using this application will result in passing the INBDE exam or achieving any specific score or license. You assume sole responsibility for your examination outcomes.
                  </p>
                  <p>
                    <strong>4. Right to Modify &amp; Delete Content:</strong> The developer reserves the absolute right, at its sole discretion, to add, modify, update, replace, alter, suspend, or delete any questions, clinical rationales, study modes, topics, features, or content at any time without prior notice or liability.
                  </p>
                  <p>
                    <strong>5. Complete Release &amp; Limitation of Liability:</strong> Under no circumstances shall the developer or affiliates be liable for any direct, indirect, incidental, consequential, special, or punitive damages, exam failure fees, or clinical liabilities. Aggregate liability is strictly capped at the total amount actually paid by you for your subscription (in the applicable currency of purchase) in the preceding twelve (12) months, or zero ($0.00 in any currency) if you used the free tier.
                  </p>
                  <p style={{ fontStyle: 'italic', opacity: 0.9, fontSize: '0.78rem', margin: '0.25rem 0' }}>
                    <strong>6. Trademark Notice &amp; Non-Affiliation:</strong> INBDE&reg; is a registered trademark of the Joint Commission on National Dental Examinations (JCNDE) and the American Dental Association (ADA). This application is an independent study resource published by third-party educators and is <strong>not affiliated with, associated with, sponsored by, or endorsed by the JCNDE, ADA</strong>, or any licensing authority.
                  </p>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0 }}>
                    By clicking &ldquo;I Understand and Agree&rdquo;, you acknowledge that you have read, understood, and agree to these terms, our Terms of Use (EULA), and Privacy Policy.
                  </p>
                </div>

                <button
                  onClick={handleAcceptDisclaimer}
                  className="primary-btn"
                  translate="no"
                  style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', padding: '0.85rem', fontSize: '1rem', fontWeight: 600, cursor: 'pointer' }}
                >
                  <ShieldCheck size={20} /> <span translate="no">{isFrench ? "Je comprends et j'accepte" : "I Understand and Agree"}</span>
                </button>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}



      {/* Top Navigation Bar */}

      <nav style={{ 

        borderBottom: '1px solid var(--border-color)', 

        background: 'var(--surface-color)',

        backdropFilter: 'blur(16px)',

        WebkitBackdropFilter: 'blur(16px)',

        position: 'sticky',

        top: 0,

        zIndex: 100,

        boxShadow: 'var(--shadow-sm)',
        paddingTop: 'var(--nav-safe-top, max(env(safe-area-inset-top, 0px), 26px))',

      }}>

        {/* Top row: logo + util buttons */}

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.45rem 1rem' }}>

          {/* Logo */}

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', cursor: 'pointer', flexShrink: 0 }} onClick={() => confirmNavigation(() => { setActiveTab('practice'); resetState(); })}>

            <img src={`${import.meta.env.BASE_URL}icons/icon-192.webp`} alt="Dental Prep Pro Logo" style={{ width: '36px', height: '36px', borderRadius: '8px', objectFit: 'cover', boxShadow: 'var(--shadow-sm)' }} />

            <h1 className="logo-text" style={{ fontSize: '1.1rem', margin: 0, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>Dental Prep Pro</h1>

          </div>



          {/* Util buttons */}

          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            {!isPremium && (
              <button 
                onClick={() => setShowPaywall(true)}
                style={{ 
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', 
                  border: 'none', borderRadius: 'var(--radius-md)', padding: '0.45rem 0.6rem', 
                  cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.3rem', 
                  color: 'white', fontWeight: 700, fontSize: '0.82rem' 
                }}
              >
                <Lock size={14} /> PRO
              </button>
            )}

            {streak > 0 && (

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', color: '#f97316', fontWeight: 700, background: 'rgba(249,115,22,0.1)', padding: '0.4rem 0.6rem', borderRadius: 'var(--radius-md)', fontSize: '0.9rem' }}>

                <Flame size={17} /><span translate="no">{streak}</span>

              </div>

            )}

            
            

            

            <button

              aria-label="Toggle language between English and French"
              translate="no"

              onClick={() => toggleLanguage()}

              style={{ background: 'var(--surface-hover)', border: '1px solid var(--border-color)', color: 'var(--text-primary)', cursor: 'pointer', padding: '0.45rem 0.65rem', borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', fontWeight: 600, fontSize: '0.85rem' }}

            >

              {isFrench ? 'FR' : 'EN'}

            </button>

            <button data-testid="dark-mode-toggle"

              aria-label="Toggle dark mode"

              onClick={() => setDarkMode(!darkMode)}

              style={{ background: 'var(--surface-hover)', border: '1px solid var(--border-color)', color: 'var(--text-primary)', cursor: 'pointer', padding: '0.45rem', borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center' }}

            >

              {darkMode ? <Sun size={18} /> : <Moon size={18} />}

            </button>

          </div>

        </div>



        {/* Bottom row: tab pills (always full-width, no wrapping) */}

        <div style={{ display: 'flex', padding: '0 0.75rem 0.6rem', gap: '0.35rem' }}>

          {[

            { id: 'practice', label: 'Study Topics', Icon: LibraryBig },

            { id: 'search',   label: 'Search',       Icon: Search },
              

            { id: 'dashboard',label: 'Dashboard',    Icon: LayoutDashboard },

          ].map(({ id, label, Icon }) => (

            <button

              key={id}

              onClick={() => confirmNavigation(() => { setActiveTab(id as any); resetState(); })}

              style={{
                  flex: 1,
                  padding: '0.45rem 0.2rem',
                  borderRadius: 'var(--radius-md)',
                  background: activeTab === id ? 'var(--accent-color)' : 'var(--surface-hover)',
                  color: activeTab === id ? 'white' : 'var(--text-secondary)',
                  fontWeight: 600,
                  fontSize: 'clamp(0.6rem, 2.5vw, 0.8rem)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.25rem',
                  border: 'none',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  textAlign: 'center',
                  lineHeight: 1.15,
                  wordBreak: 'break-word',
                  hyphens: 'auto'
                }}

            >

              <Icon size={18} /><span>{label}</span>

            </button>

          ))}

        </div>

      </nav>



      <main style={{ padding: 'clamp(0.5rem, 3vw, 1rem)', maxWidth: '1200px', margin: '0 auto', overflowX: 'hidden', position: 'relative', zIndex: 1 }}>

        <Suspense fallback={<div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>Loading...</div>}>
        <AnimatePresence mode="wait">

          {activeTab === 'dashboard' && (

            <motion.div

              key="dashboard"

              initial={{ opacity: 0, y: 20 }}

              animate={{ opacity: 1, y: 0 }}

              exit={{ opacity: 0, y: -20 }}

              transition={{ duration: 0.3 }}

            >

              <Dashboard 

                onStartFlaggedQuiz={() => handleTopicSelect('flagged')} 

                onStartSRSQuiz={() => handleTopicSelect('srs_review')}

                onStartMistakesQuiz={() => handleTopicSelect('mistakes')}
                onOpenDisclaimer={() => setShowLegalDisclaimer(true)}
              />

            </motion.div>

          )}

          

          {activeTab === 'search' && (

            <motion.div

              key="search"

              initial={{ opacity: 0, y: 20 }}

              animate={{ opacity: 1, y: 0 }}

              exit={{ opacity: 0, y: -20 }}

              transition={{ duration: 0.3 }}

            >

              <SearchComponent />

            </motion.div>

          )}

          {activeTab === 'practice' && selectedTopic === 'mistakes_list' && (
            <motion.div key="mistakes-list" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
              <MistakesList onStartMistakesQuiz={() => handleTopicSelect('mistakes')} onBack={() => setSelectedTopic(null)} />
            </motion.div>
          )}



          {activeTab === 'practice' && !selectedTopic && (

            <motion.div

              key="topics"

              initial={{ opacity: 0, y: 20 }}

              animate={{ opacity: 1, y: 0 }}

              exit={{ opacity: 0, x: -50 }}

              transition={{ duration: 0.3 }}

            >

              <TopicSelection onSelect={handleTopicSelect} />

            </motion.div>

          )}



          {activeTab === 'practice' && selectedTopic && selectedTopic !== 'mistakes_list' && !quizFinished && (

            <motion.div

              key="quiz"

              initial={{ opacity: 0, x: 50 }}

              animate={{ opacity: 1, x: 0 }}

              exit={{ opacity: 0, x: -50 }}

              transition={{ duration: 0.3 }}

            >

              <Quiz 

                topicId={selectedTopic} 

                onFinish={handleQuizFinish} 

                onBack={resetState} 

              />

            </motion.div>

          )}



          {activeTab === 'practice' && selectedTopic && selectedTopic !== 'mistakes_list' && quizFinished && (

            <motion.div

              key="results"

              initial={{ opacity: 0, scale: 0.95 }}

              animate={{ opacity: 1, scale: 1 }}

              transition={{ duration: 0.4, type: 'spring' }}

            >

              <Results score={score} total={totalQuestions} onRestart={resetState} breakdown={quizBreakdown} examReviewData={examReviewData} />

            </motion.div>

          )}

        </AnimatePresence>
        </Suspense>

      </main>



      <footer style={{ 

        padding: '2rem 1.5rem', 

        borderTop: '1px solid var(--border-color)', 

        background: 'var(--surface-color)',

        marginTop: 'auto',

        color: 'var(--text-secondary)',

        fontSize: '0.85rem',

        textAlign: 'center',

        lineHeight: 1.6

      }}>

        <div style={{ maxWidth: '800px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', color: 'var(--text-primary)', fontWeight: 600 }}>

            <ShieldCheck size={16} color="#eab308" /> Dental Prep Pro: for INBDE • Educational Tool

          </div>

          <p style={{ margin: 0 }}>
            <strong>Medical &amp; Clinical Disclaimer:</strong> Strictly for independent educational exam preparation. Does not constitute medical, dental, or clinical advice. Never use for patient care or clinical diagnostics.
          </p>
          <p style={{ margin: 0 }}>
            Questions and explanations are simulated and AI-assisted. The developers make no guarantee or warranty that using this app will result in passing the INBDE exam. Always verify clinical facts with standard peer-reviewed literature.
          </p>
          <p style={{ margin: 0, fontSize: '0.8rem', fontStyle: 'italic', opacity: 0.8 }}>
            <strong>Trademark Notice:</strong> INBDE&reg; is a registered trademark of the Joint Commission on National Dental Examinations (JCNDE) and the American Dental Association (ADA). This application is an independent study tool and is not affiliated with, endorsed by, or sponsored by the JCNDE or ADA.
          </p>

          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '1.25rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
            <button
              key="footer-btn-disclaimer"
              data-testid="footer-btn-disclaimer"
              type="button"
              translate="no"
              onClick={() => setShowLegalDisclaimer(true)}
              style={{ background: 'none', border: 'none', color: 'var(--accent-color, #0284c7)', fontSize: '0.8rem', cursor: 'pointer', textDecoration: 'underline', padding: 0 }}
            >
              <span translate="no">{isFrench ? 'Avis médical' : 'Medical Disclaimer'}</span>
            </button>
            <span key="footer-sep-1" translate="no" style={{ opacity: 0.4 }}>•</span>
            <button
              key="footer-btn-terms"
              data-testid="footer-btn-terms"
              type="button"
              translate="no"
              onClick={() => setShowTermsOfUse(true)}
              style={{ background: 'none', border: 'none', color: 'var(--accent-color, #0284c7)', fontSize: '0.8rem', cursor: 'pointer', textDecoration: 'underline', padding: 0 }}
            >
              <span translate="no">{isFrench ? "Conditions d'utilisation (CLUF)" : 'Terms of Use (EULA)'}</span>
            </button>
            <span key="footer-sep-2" translate="no" style={{ opacity: 0.4 }}>•</span>
            <button
              key="footer-btn-privacy"
              data-testid="footer-btn-privacy"
              type="button"
              translate="no"
              onClick={() => setShowPrivacyPolicy(true)}
              style={{ background: 'none', border: 'none', color: 'var(--accent-color, #0284c7)', fontSize: '0.8rem', cursor: 'pointer', textDecoration: 'underline', padding: 0 }}
            >
              <span translate="no">{isFrench ? 'Politique de confidentialité' : 'Privacy Policy'}</span>
            </button>
          </div>

          <div style={{ marginTop: '0.5rem', fontSize: '0.75rem', opacity: 0.7 }}>

            &copy; {new Date().getFullYear()} Dental Prep Pro: for INBDE. All rights reserved.

          </div>

        </div>

      </footer>

      <PrivacyPolicyModal isOpen={showPrivacyPolicy} onClose={() => setShowPrivacyPolicy(false)} />
      <TermsOfUseModal isOpen={showTermsOfUse} onClose={() => setShowTermsOfUse(false)} />
        <MedicalDisclaimerModal isOpen={showLegalDisclaimer} onClose={() => setShowLegalDisclaimer(false)} />
      <ConfirmModal
        isOpen={!!confirmNav}
        title="Leave Quiz?"
        message="Are you sure you want to leave? Your current quiz session will end."
        confirmLabel="Leave"
        confirmColor="#ef4444"
        onConfirm={() => {
          const action = confirmNav;
          setConfirmNav(null);
          action?.();
        }}
        onCancel={() => setConfirmNav(null)}
      />

          
    </div>
  );
}

export default App;













