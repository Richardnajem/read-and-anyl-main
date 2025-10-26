async function getSettings() {
  return new Promise((resolve) => chrome.runtime.sendMessage({ type: 'GET_SETTINGS' }, resolve));
}

async function saveSettings(partial) {
  return new Promise((resolve) => chrome.runtime.sendMessage({ type: 'SAVE_SETTINGS', partial }, resolve));
}

function queryActiveTab() {
  return new Promise((resolve) => {
    try {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        resolve((tabs && tabs[0]) || null);
      });
    } catch (_) {
      resolve(null);
    }
  });
}

function sendMessageToTab(tabId, message) {
  return new Promise((resolve, reject) => {
    try {
      chrome.tabs.sendMessage(tabId, message, (response) => {
        if (chrome.runtime.lastError) return reject(chrome.runtime.lastError);
        resolve(response);
      });
    } catch (err) {
      reject(err);
    }
  });
}

function showStatus(message, type = 'info') {
  const statusEl = document.getElementById('status');
  statusEl.innerHTML = `<div class="status ${type}">${message}</div>`;
  setTimeout(() => {
    statusEl.innerHTML = '';
  }, 5000);
}

function isLinkedInPage(tab) {
  if (!tab?.url) return false;
  try {
    const url = new URL(tab.url);
    return url.hostname.includes('linkedin.com');
  } catch {
    return false;
  }
}

function isLinkedInJobPage(tab) {
  if (!isLinkedInPage(tab)) return false;
  try {
    const url = new URL(tab.url);
    return url.pathname.includes('/jobs/');
  } catch {
    return false;
  }
}

async function loadApplicationHistory() {
  try {
    const response = await new Promise((resolve) => 
      chrome.runtime.sendMessage({ type: 'GET_APPLICATION_HISTORY' }, resolve)
    );
    
    const historyEl = document.getElementById('applicationHistory');
    if (!response?.ok || !response.history?.length) {
      historyEl.innerHTML = '<p class="hint">No applications yet. Start applying to jobs to see your history here.</p>';
      return;
    }
    
    const historyHtml = response.history.slice(0, 10).map(app => {
      const date = new Date(app.timestamp).toLocaleDateString();
      return `
        <div class="history-item">
          <div class="title">${app.jobDetails?.title || 'Unknown Job'}</div>
          <div class="company">${app.jobDetails?.company || 'Unknown Company'}</div>
          <div class="date">${date} - ${app.questions?.length || 0} questions</div>
        </div>
      `;
    }).join('');
    
    historyEl.innerHTML = historyHtml;
  } catch (error) {
    console.error('Failed to load application history:', error);
  }
}

async function loadQuestionBank() {
  try {
    const response = await new Promise((resolve) => 
      chrome.runtime.sendMessage({ type: 'GET_SETTINGS' }, resolve)
    );
    
    const questionBankEl = document.getElementById('questionBank');
    const questionBank = response?.settings?.questionBank || {};
    
    if (!Object.keys(questionBank).length) {
      questionBankEl.innerHTML = '<p class="hint">Questions and answers will appear here as you apply to jobs.</p>';
      return;
    }
    
    const questionsHtml = Object.entries(questionBank).slice(0, 5).map(([question, answer]) => {
      const truncatedAnswer = answer.length > 100 ? answer.substring(0, 100) + '...' : answer;
      return `
        <div class="history-item">
          <div class="title">${question}</div>
          <div class="company">${truncatedAnswer}</div>
        </div>
      `;
    }).join('');
    
    questionBankEl.innerHTML = questionsHtml;
  } catch (error) {
    console.error('Failed to load question bank:', error);
  }
}

async function init() {
  const enabledEl = document.getElementById('enabled');
  const modeEl = document.getElementById('mode');
  const answerEl = document.getElementById('answer');
  const autoApplyEl = document.getElementById('autoApply');
  const scanJobsEl = document.getElementById('scanJobs');
  const linkedinAutoApplyEl = document.getElementById('linkedinAutoApply');
  const linkedinAutoFillEl = document.getElementById('linkedinAutoFill');
  const clearHistoryEl = document.getElementById('clearHistory');
  const openOptionsEl = document.getElementById('openOptions');

  // Tab switching
  const tabs = document.querySelectorAll('.tab');
  const tabContents = document.querySelectorAll('.tab-content');
  
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const targetTab = tab.dataset.tab;
      
      tabs.forEach(t => t.classList.remove('active'));
      tabContents.forEach(content => content.classList.remove('active'));
      
      tab.classList.add('active');
      document.getElementById(`${targetTab}-tab`).classList.add('active');
      
      if (targetTab === 'history') {
        loadApplicationHistory();
        loadQuestionBank();
      }
    });
  });

  const resp = await getSettings();
  const settings = resp?.settings || {};
  const tab = await queryActiveTab();
  const host = tab?.url ? new URL(tab.url).hostname : location.hostname;
  const site = settings.siteConfig?.[host] || { enabled: false, mode: 'manual' };

  // Update UI state
  enabledEl.checked = !!site.enabled;
  modeEl.value = site.mode || 'manual';
  linkedinAutoApplyEl.checked = !!settings.linkedinAutoApply;
  linkedinAutoFillEl.checked = !!settings.linkedinAutoFill;

  // Enable/disable buttons based on page type
  const isLinkedIn = isLinkedInPage(tab);
  const isJobPage = isLinkedInJobPage(tab);
  
  autoApplyEl.disabled = !isJobPage;
  scanJobsEl.disabled = !isLinkedIn;

  // Event listeners
  enabledEl.addEventListener('change', async () => {
    const next = { ...settings };
    next.siteConfig = next.siteConfig || {};
    next.siteConfig[host] = { ...(next.siteConfig[host] || {}), enabled: enabledEl.checked };
    await saveSettings(next);
  });

  modeEl.addEventListener('change', async () => {
    const next = { ...settings };
    next.siteConfig = next.siteConfig || {};
    next.siteConfig[host] = { ...(next.siteConfig[host] || {}), mode: modeEl.value };
    await saveSettings(next);
  });

  linkedinAutoApplyEl.addEventListener('change', async () => {
    const next = { ...settings, linkedinAutoApply: linkedinAutoApplyEl.checked };
    await saveSettings(next);
  });

  linkedinAutoFillEl.addEventListener('change', async () => {
    const next = { ...settings, linkedinAutoFill: linkedinAutoFillEl.checked };
    await saveSettings(next);
  });

  answerEl.addEventListener('click', async () => {
    if (!tab?.id) return;
    try {
      showStatus('Filling answers...', 'info');
      try { await sendMessageToTab(tab.id, { type: 'ENABLE_DEBUG' }); } catch (_) {}
      await sendMessageToTab(tab.id, { type: 'TRIGGER_ANSWER' });
      showStatus('Answers filled successfully!', 'success');
    } catch (error) {
      showStatus('Failed to fill answers', 'error');
    }
    setTimeout(() => window.close(), 2000);
  });

  autoApplyEl.addEventListener('click', async () => {
    if (!tab?.id) return;
    try {
      showStatus('Starting auto-apply...', 'info');
      const response = await sendMessageToTab(tab.id, { type: 'AUTO_APPLY_JOB' });
      if (response?.ok && response.result?.success) {
        showStatus(`Success! ${response.result.message}`, 'success');
      } else {
        showStatus(`Failed: ${response?.result?.error || 'Unknown error'}`, 'error');
      }
    } catch (error) {
      showStatus('Auto-apply failed', 'error');
    }
  });

  scanJobsEl.addEventListener('click', async () => {
    if (!tab?.id) return;
    try {
      showStatus('Scanning jobs page...', 'info');
      const response = await sendMessageToTab(tab.id, { type: 'SCAN_JOBS_PAGE' });
      if (response?.ok && response.result?.success) {
        const { jobs, easyApplyCount } = response.result;
        showStatus(`Found ${jobs.length} Easy Apply jobs`, 'success');
      } else {
        showStatus(`Scan failed: ${response?.result?.error || 'Unknown error'}`, 'error');
      }
    } catch (error) {
      showStatus('Job scan failed', 'error');
    }
  });

  clearHistoryEl.addEventListener('click', async () => {
    if (confirm('Are you sure you want to clear all application history and question bank?')) {
      try {
        await new Promise((resolve) => 
          chrome.runtime.sendMessage({ type: 'CLEAR_APPLICATION_DATA' }, resolve)
        );
        showStatus('History cleared', 'success');
        loadApplicationHistory();
        loadQuestionBank();
      } catch (error) {
        showStatus('Failed to clear history', 'error');
      }
    }
  });

  openOptionsEl.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });
}

init();
