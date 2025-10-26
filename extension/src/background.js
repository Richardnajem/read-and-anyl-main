// Background service worker for MV3
// Implements a fully local answer generator using stored resume text

const DEFAULT_SETTINGS = {
  // Persisted user data
  resumeText: '',
  siteConfig: {}, // {hostname: {enabled: true, mode: 'auto'|'manual'}}
  persona: {
    role: 'Senior Software Engineer',
    tone: 'concise, confident, collaborative',
    extra: ''
  },
  // LinkedIn automation settings
  linkedinAutoApply: false,
  linkedinAutoFill: true,
  // Application data storage
  applicationHistory: [], // Array of {jobDetails, questions, answers, timestamp}
  questionBank: {} // Map of question text to best answer
};

async function getSettings() {
  return new Promise((resolve) => {
    chrome.storage.sync.get(['settings'], ({ settings }) => {
      resolve({ ...DEFAULT_SETTINGS, ...(settings || {}) });
    });
  });
}

async function saveSettings(next) {
  return new Promise((resolve) => {
    chrome.storage.sync.set({ settings: next }, () => resolve());
  });
}

function buildSystemPrompt(persona) {
  const { role, tone, extra } = persona || {};
  return [
    `You are ${role || 'an experienced professional'} answering interview questions on web forms.`,
    `Write in a ${tone || 'clear and concise'} tone.`,
    extra ? `Additional persona guidance: ${extra}` : null,
    'Prefer structured, high-signal answers with brief bullet points where useful.',
  ].filter(Boolean).join('\n');
}

// ------------------------------
// Local resume-based generator
// ------------------------------

const STOPWORDS = new Set([
  'the','and','for','with','that','this','from','have','has','was','were','are','our','your','you','i','me','my','we','us','to','of','in','on','at','as','by','or','an','a','it','is','be','been','but','so','if','then','than','over','into','out','up','down','about','across','within','without','per'
]);

function normalizeWhitespace(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

function tokenize(text) {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9%+\.\-\s]/g, ' ') // keep digits and %/+/.- for metrics
    .split(/\s+/)
    .filter(Boolean);
}

function extractKeywords(text, max = 24) {
  const terms = tokenize(text).filter(t => t.length >= 3 && !STOPWORDS.has(t));
  const freq = new Map();
  for (const t of terms) freq.set(t, (freq.get(t) || 0) + 1);
  return Array.from(freq.entries())
    .sort((a,b) => b[1] - a[1])
    .slice(0, max)
    .map(([t]) => t);
}

function splitResumeIntoItems(resumeText) {
  const lines = (resumeText || '').split(/\r?\n/);
  const items = [];
  for (const raw of lines) {
    const line = normalizeWhitespace(raw);
    if (!line) continue;
    // Treat bullet-like lines or sentences as items
    if (/^[\-•·\*\u2022]/.test(line) || line.length > 40) {
      items.push(line.replace(/^[\-•·\*\u2022]\s*/, ''));
    }
  }
  return items;
}

function scoreItemRelevance(item, keywordSet) {
  // Simple overlap score, weighted by presence of numbers/metrics
  const tokens = tokenize(item);
  let overlap = 0;
  for (const tok of tokens) if (keywordSet.has(tok)) overlap += 1;
  const hasMetric = /\b\d{1,4}(?:%|x|x\b|\b)\b|\b\d+\.\d+\b/.test(item);
  const hasLeadership = /(lead|led|mentor|mentored|managed|owner|owned|drive|drove|architect|designed)/i.test(item);
  let score = overlap;
  if (hasMetric) score += 1.5;
  if (hasLeadership) score += 0.5;
  return score;
}

function pickTop(items, question, pageContext, k = 5) {
  const keywords = new Set([
    ...extractKeywords(question || ''),
    ...extractKeywords(pageContext || '')
  ]);
  const scored = items.map((it) => ({ item: it, score: scoreItemRelevance(it, keywords) }));
  return scored
    .filter(s => s.score > 0)
    .sort((a,b) => b.score - a.score)
    .slice(0, k)
    .map(s => s.item);
}

function composeAnswer({ question, persona, picks }) {
  // Produce answer text only; do not prepend persona/system or a question header
  if (!picks || picks.length === 0) {
    return [
      'Here is a concise answer grounded in my experience:',
      '- I align my experience to the role by focusing on impact and clear business outcomes.',
      '- I communicate trade-offs, collaborate closely with stakeholders, and iterate quickly.',
      '- When appropriate, I back claims with metrics and specific examples.'
    ].join('\n').trim();
  }
  const bullets = picks.map(p => `- ${p}`);
  return [
    'Relevant experience from my resume:',
    ...bullets,
    '',
    'I tailor these examples to the question by emphasizing results, the reasoning behind decisions, and lessons learned.'
  ].join('\n').trim();
}

async function generateAnswerFromResume(questionText, pageContext) {
  const settings = await getSettings();
  const persona = settings.persona || {};
  const resumeText = settings.resumeText || '';
  const items = splitResumeIntoItems(resumeText);
  const picks = pickTop(items, questionText, pageContext, 6);
  return composeAnswer({ question: questionText, persona, picks });
}

async function draftAnswer(questionText, pageContext) {
  return await generateAnswerFromResume(questionText, pageContext);
}

function evaluateAnswerQuality(answer) {
  const txt = (answer || '').trim();
  if (!txt) return { quality: 'weak', reason: 'empty answer' };
  if (/Here is a concise answer grounded in my experience:/i.test(txt)) {
    return { quality: 'weak', reason: 'generic template used' };
  }
  if (txt.length < 110) {
    return { quality: 'weak', reason: 'too short' };
  }
  const hasBullets = /\n\-\s/.test(txt);
  const hasMetric = /\b\d{1,4}(?:%|x|\b)/.test(txt) || /\b\d+\.\d+\b/.test(txt);
  if (hasBullets && hasMetric) return { quality: 'good', reason: 'structured and metric-backed' };
  if (hasBullets) return { quality: 'ok', reason: 'structured but low metrics' };
  return { quality: 'ok', reason: 'adequate length' };
}

function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

// Question similarity matching
function calculateSimilarity(text1, text2) {
  if (!text1 || !text2) return 0;
  
  const normalize = (text) => text.toLowerCase().replace(/[^\w\s]/g, '').trim();
  const words1 = new Set(normalize(text1).split(/\s+/));
  const words2 = new Set(normalize(text2).split(/\s+/));
  
  const intersection = new Set([...words1].filter(x => words2.has(x)));
  const union = new Set([...words1, ...words2]);
  
  return intersection.size / union.size;
}

async function findBestAnswer(question, questionBank) {
  let bestMatch = null;
  let bestScore = 0;
  
  for (const [savedQuestion, answer] of Object.entries(questionBank)) {
    const similarity = calculateSimilarity(question, savedQuestion);
    if (similarity > bestScore && similarity > 0.7) { // 70% similarity threshold
      bestScore = similarity;
      bestMatch = answer;
    }
  }
  
  return bestMatch;
}

async function updateQuestionBank(questions, answers) {
  const settings = await getSettings();
  const questionBank = { ...settings.questionBank };
  
  for (let i = 0; i < questions.length; i++) {
    const question = questions[i];
    const answer = answers[i];
    
    if (question && answer) {
      // Check if we have a similar question with a better answer
      const existingAnswer = await findBestAnswer(question, questionBank);
      if (!existingAnswer || answer.length > existingAnswer.length) {
        questionBank[question] = answer;
      }
    }
  }
  
  const updatedSettings = { ...settings, questionBank };
  await saveSettings(updatedSettings);
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const { type } = message || {};
  if (type === 'DRAFT_ANSWER') {
    (async () => {
      try {
        const answer = await draftAnswer(message.questionText, message.pageContext);
        const { quality, reason } = evaluateAnswerQuality(answer);
        sendResponse({ ok: true, answer, quality, reason });
      } catch (error) {
        sendResponse({ ok: false, error: String(error?.message || error) });
      }
    })();
    return true; // keep port open
  }
  if (type === 'SAVE_APPLICATION_DATA') {
    (async () => {
      try {
        const settings = await getSettings();
        const { data } = message;
        
        // Add to application history
        const updatedHistory = [data, ...settings.applicationHistory].slice(0, 100); // Keep last 100 applications
        
        // Update question bank
        const questions = data.questions.map(q => q.question);
        const answers = data.questions.map(q => q.answer);
        await updateQuestionBank(questions, answers);
        
        const updatedSettings = { ...settings, applicationHistory: updatedHistory };
        await saveSettings(updatedSettings);
        
        sendResponse({ ok: true });
      } catch (error) {
        sendResponse({ ok: false, error: String(error?.message || error) });
      }
    })();
    return true;
  }
  if (type === 'GET_SAVED_ANSWERS') {
    (async () => {
      try {
        const settings = await getSettings();
        const { questions } = message;
        const answers = [];
        
        for (const question of questions) {
          const savedAnswer = await findBestAnswer(question, settings.questionBank);
          answers.push(savedAnswer || '');
        }
        
        sendResponse({ ok: true, answers });
      } catch (error) {
        sendResponse({ ok: false, error: String(error?.message || error) });
      }
    })();
    return true;
  }
  if (type === 'GET_APPLICATION_HISTORY') {
    (async () => {
      try {
        const settings = await getSettings();
        sendResponse({ ok: true, history: settings.applicationHistory });
      } catch (error) {
        sendResponse({ ok: false, error: String(error?.message || error) });
      }
    })();
    return true;
  }
  if (type === 'CLEAR_APPLICATION_DATA') {
    (async () => {
      try {
        const settings = await getSettings();
        const updatedSettings = { 
          ...settings, 
          applicationHistory: [], 
          questionBank: {} 
        };
        await saveSettings(updatedSettings);
        sendResponse({ ok: true });
      } catch (error) {
        sendResponse({ ok: false, error: String(error?.message || error) });
      }
    })();
    return true;
  }
  if (type === 'GET_SETTINGS') {
    (async () => {
      const settings = await getSettings();
      sendResponse({ ok: true, settings });
    })();
    return true;
  }
  if (type === 'SAVE_SETTINGS') {
    (async () => {
      const settings = await getSettings();
      const next = { ...settings, ...(message?.partial || {}) };
      await saveSettings(next);
      sendResponse({ ok: true });
    })();
    return true;
  }
});
