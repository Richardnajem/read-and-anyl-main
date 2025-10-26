// Content script: detects question fields and can auto-fill answers

const QUESTION_SELECTORS = [
  // Text inputs
  'textarea',
  'input[type="text"]',
  'input:not([type])',
  'input[type="search"]',
  'input[type="email"]',
  'input[type="tel"]',
  'input[type="url"]',
  'input[type="number"]',
  'input[type="password"]',
  
  // Rich text editors
  '[role="textbox"]',
  'div[contenteditable="true"]',
  'quill-editor',
  '.ql-editor',
  '.ProseMirror',
  '.ck-content',
  '.mce-content-body',
  '.notion-page-content [contenteditable="true"]',
  
  // List/Selection inputs
  'select',
  'input[type="radio"]',
  'input[type="checkbox"]',
  'input[type="date"]',
  'input[type="time"]',
  'input[type="datetime-local"]',
  
  // LinkedIn specific selectors
  '.jobs-easy-apply-form-element input',
  '.jobs-easy-apply-form-element select',
  '.jobs-easy-apply-form-element textarea',
  '.jobs-easy-apply-form-element [role="combobox"]',
  '.jobs-easy-apply-form-element [role="listbox"]',
  '.jobs-easy-apply-form-element [role="option"]',
  '.jobs-easy-apply-form-element .artdeco-dropdown',
  '.jobs-easy-apply-form-element .artdeco-select',
  
  // Generic form elements
  'form input:not([type="hidden"]):not([type="submit"]):not([type="button"])',
  'form select',
  'form textarea',
  'form [role="combobox"]',
  'form [role="listbox"]',
  'form [role="radiogroup"] input',
  'form [role="checkbox"] input',
  
  // Additional common selectors
  '.form-control',
  '.form-input',
  '.form-field',
  '.input-field',
  '.text-input',
  '.select-input',
  '.dropdown-input'
];

const DEBUG = (() => {
  try { return !!(window.__INTERVIEW_AUTOFILL_DEBUG__ || localStorage.getItem('autofill_debug')); } catch (_) { return false; }
})();

function logDebug(...args) { if (DEBUG) try { console.debug('[Autofill]', ...args); } catch (_) {} }

function isLinkedInHost() {
  const h = location.hostname || '';
  return /(\.|^)linkedin\.com$/i.test(h);
}

function isLinkedInJobsPage() {
  if (!isLinkedInHost()) return false;
  const path = location.pathname || '';
  return /^\/jobs\b/.test(path) || /^\/jobs\/search\b/.test(path);
}

function isLinkedInJobDetailPage() {
  if (!isLinkedInHost()) return false;
  const path = location.pathname || '';
  return /^\/jobs\/view\b/.test(path);
}

function findEasyApplyButtons() {
  if (!isLinkedInHost()) return [];
  
  const selectors = [
    'button[aria-label*="Easy Apply"]',
    'button[aria-label*="Easy apply"]',
    'button:contains("Easy Apply")',
    '.jobs-apply-button--top-card button',
    '.jobs-apply-button button',
    'button[data-easy-apply-id]',
    'button[data-control-name="jobdetails_topcard_inapply"]'
  ];
  
  const buttons = [];
  for (const selector of selectors) {
    const elements = document.querySelectorAll(selector);
    for (const el of elements) {
      const text = (el.innerText || el.textContent || '').toLowerCase();
      if (text.includes('easy apply') || text.includes('apply')) {
        buttons.push(el);
      }
    }
  }
  
  return buttons;
}

function getJobDetails() {
  if (!isLinkedInHost()) return null;
  
  const jobTitle = document.querySelector('h1.job-title, h1[data-test-id="job-title"], .jobs-unified-top-card__job-title')?.innerText?.trim();
  const company = document.querySelector('.jobs-unified-top-card__company-name, .jobs-unified-top-card__subtitle-primary-grouping a')?.innerText?.trim();
  const location = document.querySelector('.jobs-unified-top-card__bullet, .jobs-unified-top-card__subtitle-secondary-grouping')?.innerText?.trim();
  const jobId = location.pathname.match(/\/jobs\/view\/(\d+)/)?.[1];
  
  return {
    title: jobTitle,
    company: company,
    location: location,
    jobId: jobId,
    url: location.href,
    timestamp: Date.now()
  };
}

function isLikelyQuestionLabel(text) {
  if (!text) return false;
  const t = text.trim().toLowerCase();
  return (
    /\?\s*$/.test(t) ||
    t.includes('why do you want') ||
    t.includes('tell me about') ||
    t.includes('experience') ||
    t.includes('challenge') ||
    t.includes('conflict') ||
    t.includes('impact') ||
    t.includes('project') ||
    t.includes('strength') ||
    t.includes('weakness') ||
    t.includes('situation') ||
    t.includes('example') ||
    t.includes('describe') ||
    t.includes('how did you') ||
    t.includes('what would you') ||
    t.includes('cover letter') ||
    t.includes('motivation letter') ||
    t.includes('why us') ||
    t.includes('why company') ||
    t.includes('why this') ||
    t.includes('tell us') ||
    t.includes('anything else') ||
    t.includes('additional information') ||
    t.includes('essay') ||
    t.includes('statement') ||
    t.includes('background') ||
    t.includes('portfolio') ||
    t.includes('accomplishment') ||
    // Screener-style prompts common on LinkedIn apply flows
    /\bhow many years\b/.test(t) ||
    /\byears of experience\b/.test(t) ||
    /\bare you willing\b/.test(t) ||
    /\bdo you have\b/.test(t) ||
    /\bauthori[sz]ation to work\b/.test(t) ||
    /\bsalary (?:range|expectation|expectations)\b/.test(t) ||
    /\bwork (?:permit|authorization)\b/.test(t) ||
    /\bcover letter\b/.test(t) ||
    /\badditional (?:information|details)\b/.test(t) ||
    /\bplease provide\b/.test(t) ||
    /\bexplain\b/.test(t) ||
    /\bwhy (?:us|this|company)\b/.test(t) ||
    // List/selection question patterns
    /\bselect\b/.test(t) ||
    /\bchoose\b/.test(t) ||
    /\bprefer\b/.test(t) ||
    /\bavailable\b/.test(t) ||
    /\bwilling to\b/.test(t) ||
    /\bcan you\b/.test(t) ||
    /\bdo you\b/.test(t) ||
    /\bhave you\b/.test(t) ||
    /\bwill you\b/.test(t) ||
    /\bwould you\b/.test(t) ||
    /\bhow would you\b/.test(t) ||
    /\bwhat is your\b/.test(t) ||
    /\bwhen can you\b/.test(t) ||
    /\bwhere are you\b/.test(t) ||
    /\bwhich\b/.test(t) ||
    /\bhow often\b/.test(t) ||
    /\bhow much\b/.test(t) ||
    /\bhow long\b/.test(t) ||
    // Common form field patterns
    /\brequired\b/.test(t) ||
    /\boptional\b/.test(t) ||
    /\bplease\b/.test(t) ||
    /\benter\b/.test(t) ||
    /\binput\b/.test(t) ||
    /\bfill\b/.test(t) ||
    // LinkedIn specific patterns
    /\bjob application\b/.test(t) ||
    /\bapplication form\b/.test(t) ||
    /\beasy apply\b/.test(t) ||
    /\bquick apply\b/.test(t) ||
    /\bapply now\b/.test(t)
  );
}

function isStrongQuestionLabel(text) {
  if (!text) return false;
  const t = text.trim().toLowerCase();
  return /\?\s*$/.test(t) || /\b(tell me about|describe|why|how did you|what would you|please provide|explain)\b/.test(t);
}

function getFieldLabel(node) {
  // Derive a human-readable label for a field from multiple sources
  // 1) <label for="id"> association
  try {
    const id = node.getAttribute?.('id');
    if (id) {
      const forLabel = document.querySelector(`label[for="${CSS.escape(id)}"]`);
      if (forLabel) return (forLabel.innerText || forLabel.textContent || '').trim();
    }
  } catch (_) {}

  // 2) node.labels (native association)
  if (node.labels && node.labels.length > 0) {
    return Array.from(node.labels).map(l => l.innerText || l.textContent || '').join(' ').trim();
  }

  // 3) aria-labelledby -> resolve referenced element text
  const ariaLabelledBy = node.getAttribute?.('aria-labelledby');
  if (ariaLabelledBy) {
    const ids = ariaLabelledBy.split(/\s+/).filter(Boolean);
    const parts = ids.map(id => document.getElementById(id)).filter(Boolean).map(el => el.innerText || el.textContent || '');
    const txt = parts.join(' ').trim();
    if (txt) return txt;
  }

  // 3b) aria-describedby often holds the question copy on LinkedIn
  const ariaDescribedBy = node.getAttribute?.('aria-describedby');
  if (ariaDescribedBy) {
    const ids = ariaDescribedBy.split(/\s+/).filter(Boolean);
    const parts = ids.map(id => document.getElementById(id)).filter(Boolean).map(el => el.innerText || el.textContent || '');
    const txt = parts.join(' ').trim();
    if (txt) return txt;
  }

  // 4) aria-label / placeholder
  const direct = [
    node.getAttribute?.('aria-label'),
    node.getAttribute?.('placeholder')
  ].filter(Boolean).join(' ').trim();
  if (direct) return direct;

  // 5) Nearby headings/legends/labels
  const preceding = node.closest('div, section, label, form, fieldset, article');
  let headerText = '';
  if (preceding) {
    const header = preceding.querySelector('h1, h2, h3, h4, h5, h6, legend, label, strong');
    if (header) headerText = header.innerText || header.textContent || '';
  }
  if (headerText && headerText.trim()) return headerText.trim();

  // 6) Previous sibling text blocks commonly used as prompts
  try {
    let prev = node.previousElementSibling;
    let hops = 0;
    while (prev && hops < 4) {
      const txt = (prev.innerText || prev.textContent || '').trim();
      if (txt && txt.length > 0 && txt.length < 500) return txt;
      prev = prev.previousElementSibling;
      hops += 1;
    }
  } catch (_) {}

  return '';
}

function collectPageContext() {
  const title = document.title || '';
  const metaDesc = document.querySelector('meta[name="description"]')?.content || '';
  const job = Array.from(document.querySelectorAll('h1, h2'))
    .map(e => e.innerText || e.textContent || '')
    .join(' \n');
  return [title, metaDesc, job].filter(Boolean).join('\n');
}

function setNativeValue(element, value) {
  try {
    const tag = element.tagName?.toLowerCase();
    const proto = tag === 'textarea'
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor && descriptor.set) {
      descriptor.set.call(element, value);
      return true;
    }
  } catch (_) {}
  try { element.value = value; return true; } catch (_) {}
  return false;
}

function setFieldValue(field, value, fieldType = null) {
  if (!field) return false;
  
  const tag = field.tagName?.toLowerCase();
  const type = fieldType || getFieldType(field);
  
  try { field.focus(); } catch (_) {}
  
  if (type === 'select') {
    // Handle dropdown/select fields
    const val = (value || '').toString().toLowerCase();
    const options = field.querySelectorAll('option');
    
    for (const option of options) {
      const optionText = (option.textContent || '').toLowerCase();
      const optionValue = (option.value || '').toLowerCase();
      
      if (optionText.includes(val) || optionValue.includes(val) || 
          val.includes(optionText) || val.includes(optionValue)) {
        option.selected = true;
        field.value = option.value;
        try { field.dispatchEvent(new Event('change', { bubbles: true })); } catch (_) {}
        logDebug('Set select value', { value: option.value, text: option.textContent });
        return true;
      }
    }
    
    // If no match found, try to set by value directly
    if (field.value !== undefined) {
      field.value = value;
      try { field.dispatchEvent(new Event('change', { bubbles: true })); } catch (_) {}
      logDebug('Set select value directly', { value });
      return true;
    }
    return false;
  }
  
  if (type === 'radio') {
    // Handle radio button groups
    const val = (value || '').toString().toLowerCase();
    const name = field.name;
    if (name) {
      const groupElements = document.querySelectorAll(`input[name="${name}"]`);
      for (const el of groupElements) {
        const optionText = (el.nextElementSibling?.textContent || '').toLowerCase();
        const optionValue = (el.value || '').toLowerCase();
        
        if (optionText.includes(val) || optionValue.includes(val) || 
            val.includes(optionText) || val.includes(optionValue)) {
          el.checked = true;
          try { el.dispatchEvent(new Event('change', { bubbles: true })); } catch (_) {}
          logDebug('Set radio value', { value: el.value, text: optionText });
          return true;
        }
      }
    }
    return false;
  }
  
  if (type === 'checkbox') {
    // Handle checkbox fields
    const val = (value || '').toString().toLowerCase();
    const checkboxText = (field.nextElementSibling?.textContent || '').toLowerCase();
    const checkboxValue = (field.value || '').toLowerCase();
    
    // Check for positive responses
    const positiveResponses = ['yes', 'true', '1', 'y', 'agree', 'accept', 'authorized', 'eligible'];
    const shouldCheck = positiveResponses.some(pos => val.includes(pos)) || 
                       checkboxText.includes(val) || checkboxValue.includes(val);
    
    if (shouldCheck !== field.checked) {
      field.checked = shouldCheck;
      try { field.dispatchEvent(new Event('change', { bubbles: true })); } catch (_) {}
      logDebug('Set checkbox value', { checked: shouldCheck, value, text: checkboxText });
      return true;
    }
    return false;
  }
  
  if (type === 'date' || type === 'time' || type === 'datetime-local') {
    // Handle date/time fields
    const val = (value || '').toString();
    if (val) {
      field.value = val;
      try { field.dispatchEvent(new Event('change', { bubbles: true })); } catch (_) {}
      logDebug('Set date/time value', { value: val });
      return true;
    }
    return false;
  }
  
  if (type === 'combobox' || type === 'listbox') {
    // Handle custom combobox/listbox elements
    const val = (value || '').toString().toLowerCase();
    const options = field.querySelectorAll('[role="option"]');
    
    for (const option of options) {
      const optionText = (option.textContent || '').toLowerCase();
      const optionValue = (option.getAttribute?.('data-value') || '').toLowerCase();
      
      if (optionText.includes(val) || optionValue.includes(val) || 
          val.includes(optionText) || val.includes(optionValue)) {
        option.click();
        logDebug('Set combobox value', { value: optionText });
        return true;
      }
    }
    return false;
  }
  
  // Handle text inputs, textareas, and contenteditable
  if (tag === 'textarea' || (tag === 'input' && ['text', 'email', 'tel', 'url', 'number'].includes(field.type))) {
    const val = (value || '').toString();
    try { field.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, composed: true, inputType: 'insertFromPaste', data: val })); } catch (_) {}
    setNativeValue(field, val);
    try { field.setSelectionRange?.(val.length, val.length); } catch (_) {}
    try { field.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertFromPaste', data: val })); } catch (_) {}
    try { field.dispatchEvent(new Event('change', { bubbles: true, composed: true })); } catch (_) {}
    try { field.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true })); } catch (_) {}
    logDebug('Set value on input/textarea', { placeholder: field.placeholder, valueLen: val.length });
    return true;
  }
  
  if (field.isContentEditable || tag === 'div') {
    const val = (value || '').toString();
    try {
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(field);
      sel.removeAllRanges();
      sel.addRange(range);
      // Fire beforeinput to satisfy editors listening for it
      try { field.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, composed: true, inputType: 'insertFromPaste', data: val })); } catch (_) {}
      // Attempt insertText first
      if (!document.execCommand('insertText', false, val)) {
        // Fallback to insertHTML
        document.execCommand('insertHTML', false, val.replace(/\n/g, '<br/>'));
      }
    } catch (_) {
      field.innerHTML = val
        .replace(/\n\n/g, '<br/><br/>')
        .replace(/\n/g, '<br/>');
    }
    try { field.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertFromPaste', data: val })); } catch (_) {}
    try { field.dispatchEvent(new Event('change', { bubbles: true, composed: true })); } catch (_) {}
    try { field.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true })); } catch (_) {}
    logDebug('Inserted text into contenteditable', { valueLen: val.length });
    return true;
  }
  
  return false;
}

const FILLED_ATTR = 'data-autofilled';
const filledNodes = new WeakSet();

function isLinkedInNonQuestionField(node, label, placeholder) {
  if (!isLinkedInHost()) return false;
  const pl = (placeholder || '').toLowerCase();
  const lb = (label || '').toLowerCase();
  const near = node.closest('section, form, article, div');
  const nearText = (near?.innerText || near?.textContent || '').toLowerCase();

  // Exclude search, messaging, comments, and feed composers
  const isSearch = node.matches('input[type="search"], input[role="searchbox"], input.search-global-typeahead__input') || /search/.test(pl) || /search/.test(lb);
  const isMessaging = nearText.includes('send message') || near?.querySelector?.('.msg-form__contenteditable');
  const isComment = nearText.includes('comment') && nearText.includes('post');
  const isFeedComposer = nearText.includes('start a post') || nearText.includes('share your thoughts');
  if (isSearch || isMessaging || isComment || isFeedComposer) return true;
  return false;
}

function isInLinkedInApplyContainer(node) {
  if (!isLinkedInHost() || !node) return false;
  const container = node.closest('.jobs-easy-apply-modal, .jobs-apply-form, .jobs-apply-page, .jobs-easy-apply-content, artdeco-modal');
  if (!container) return false;
  const txt = (container.innerText || container.textContent || '').toLowerCase();
  return /easy apply|apply|application|screening|additional questions|cover letter/.test(txt);
}

function getFieldType(node) {
  const tag = node.tagName?.toLowerCase();
  const type = node.type?.toLowerCase();
  
  if (tag === 'select') return 'select';
  if (tag === 'textarea') return 'textarea';
  if (tag === 'input') {
    if (type === 'radio') return 'radio';
    if (type === 'checkbox') return 'checkbox';
    if (type === 'date' || type === 'time' || type === 'datetime-local') return 'date';
    return 'input';
  }
  if (node.isContentEditable) return 'contenteditable';
  if (node.getAttribute?.('role') === 'combobox') return 'combobox';
  if (node.getAttribute?.('role') === 'listbox') return 'listbox';
  if (node.getAttribute?.('role') === 'textbox') return 'textbox';
  
  return 'unknown';
}

function isListAnswerField(node) {
  const fieldType = getFieldType(node);
  return ['select', 'radio', 'checkbox', 'combobox', 'listbox'].includes(fieldType);
}

function getListOptions(node) {
  const options = [];
  const fieldType = getFieldType(node);
  
  if (fieldType === 'select') {
    const optionElements = node.querySelectorAll('option');
    for (const option of optionElements) {
      if (option.value && option.value !== '') {
        options.push({
          value: option.value,
          text: option.textContent?.trim() || option.value,
          selected: option.selected
        });
      }
    }
  } else if (fieldType === 'radio' || fieldType === 'checkbox') {
    const name = node.name;
    if (name) {
      const groupElements = document.querySelectorAll(`input[name="${name}"]`);
      for (const el of groupElements) {
        options.push({
          value: el.value,
          text: el.nextElementSibling?.textContent?.trim() || el.value,
          selected: el.checked
        });
      }
    }
  } else if (fieldType === 'combobox' || fieldType === 'listbox') {
    const optionElements = node.querySelectorAll('[role="option"]');
    for (const option of optionElements) {
      options.push({
        value: option.getAttribute?.('data-value') || option.textContent?.trim(),
        text: option.textContent?.trim(),
        selected: option.getAttribute?.('aria-selected') === 'true'
      });
    }
  }
  
  return options;
}

function findQuestionFields() {
  const fields = [];
  const candidates = document.querySelectorAll(QUESTION_SELECTORS.join(','));
  
  for (const node of candidates) {
    if (node.hasAttribute?.(FILLED_ATTR) || filledNodes.has(node)) continue;
    if (!node.offsetParent && node.style.display !== 'none') continue; // Skip hidden elements
    
    const label = getFieldLabel(node);
    const fieldType = getFieldType(node);
    const placeholder = node.getAttribute?.('placeholder') || '';
    
    if (isLinkedInNonQuestionField(node, label, placeholder)) {
      logDebug('Skipping non-question field', { label, placeholder, fieldType });
      continue;
    }

    // In LinkedIn Easy Apply, be more inclusive
    const inLinkedInApply = isInLinkedInApplyContainer(node);
    if (inLinkedInApply) {
      // Include all form fields in LinkedIn Easy Apply
      const fieldData = {
        node,
        label: label || placeholder || 'application question',
        type: fieldType,
        options: isListAnswerField(node) ? getListOptions(node) : null
      };
      fields.push(fieldData);
      continue;
    }
    
    // Check if it's a question based on label
    if (isLikelyQuestionLabel(label)) {
      const fieldData = {
        node,
        label,
        type: fieldType,
        options: isListAnswerField(node) ? getListOptions(node) : null
      };
      fields.push(fieldData);
      continue;
    }
    
    // Heuristic: long placeholder or within sections named questions/application
    const near = node.closest('section, div, fieldset, form');
    const nearText = near?.querySelector('h2, h3, h4, legend, label, .form-label, .field-label')?.innerText?.toLowerCase?.() || '';
    const rows = Number(node.getAttribute?.('rows') || 0);
    const maxLength = Number(node.getAttribute?.('maxlength') || 0);
    const ariaMultiline = node.getAttribute?.('aria-multiline') === 'true';

    const isLikelyQuestion = (
      placeholder?.length > 20 ||
      rows >= 3 ||
      ariaMultiline ||
      maxLength >= 120 ||
      nearText.includes('questions') ||
      nearText.includes('application') ||
      nearText.includes('cover letter') ||
      nearText.includes('motivation') ||
      nearText.includes('experience') ||
      nearText.includes('skills') ||
      nearText.includes('education') ||
      nearText.includes('availability') ||
      nearText.includes('salary') ||
      nearText.includes('location') ||
      nearText.includes('relocation') ||
      nearText.includes('authorization') ||
      nearText.includes('work permit') ||
      // List/selection fields are often questions
      isListAnswerField(node) ||
      // Fields with specific question patterns
      /^(how|what|when|where|why|which|who)\b/i.test(label) ||
      /\?$/.test(label) ||
      /years?\s+of\s+experience/i.test(label) ||
      /are\s+you\s+willing/i.test(label) ||
      /do\s+you\s+have/i.test(label)
    );

    if (isLikelyQuestion) {
      if (!isLinkedInNonQuestionField(node, label, placeholder)) {
        const fieldData = {
          node,
          label: label || placeholder || nearText || 'form field',
          type: fieldType,
          options: isListAnswerField(node) ? getListOptions(node) : null
        };
        fields.push(fieldData);
      } else {
        logDebug('Heuristic candidate rejected (LinkedIn non-question)', { label, placeholder, fieldType });
      }
      continue;
    }

    // As a final fallback, include textareas/contenteditables and select fields
    if (tag === 'textarea' || node.isContentEditable || tag === 'select') {
      if (!isLinkedInNonQuestionField(node, label, placeholder)) {
        const fieldData = {
          node,
          label: label || placeholder || 'form field',
          type: fieldType,
          options: isListAnswerField(node) ? getListOptions(node) : null
        };
        fields.push(fieldData);
      } else {
        logDebug('Fallback candidate rejected (LinkedIn non-question)', { label, placeholder, fieldType });
      }
    }
  }
  
  logDebug('Found question fields', { count: fields.length, types: fields.map(f => f.type) });
  return fields;
}

async function askForAnswer(questionText, pageContext) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: 'DRAFT_ANSWER', questionText, pageContext }, (resp) => {
      if (!resp?.ok) return resolve({ ok: false, error: resp?.error || 'Unknown error' });
      resolve({ ok: true, answer: resp.answer, quality: resp.quality, reason: resp.reason });
    });
  });
}

function isWeakAnswer(answer, quality) {
  const txt = (answer || '').trim();
  if (quality === 'weak') return true;
  if (txt.length < 90) return true;
  if (/Here is a concise answer grounded in my experience:/i.test(txt)) return true;
  return false;
}

async function generateAnswerForField(field, pageContext) {
  const { node, label, type, options } = field;
  const questionText = label.toLowerCase();
  
  // For list/selection fields, try to find a suitable option
  if (options && options.length > 0) {
    // Experience-related questions
    if (/years?\s+of\s+experience|experience\s+level|how\s+many\s+years/i.test(questionText)) {
      for (const option of options) {
        if (/3|4|5|6|7|8|9|10|\+/.test(option.text)) {
          return option.value;
        }
      }
    }
    
    // Work authorization questions
    if (/authorization|work\s+permit|eligible|citizen|visa|sponsor/i.test(questionText)) {
      for (const option of options) {
        if (/yes|authorized|eligible|citizen|permanent|green\s+card/i.test(option.text.toLowerCase())) {
          return option.value;
        }
      }
    }
    
    // Willingness/availability questions
    if (/willing|relocate|remote|travel|overtime|weekend/i.test(questionText)) {
      for (const option of options) {
        if (/yes|willing|open|flexible|available/i.test(option.text.toLowerCase())) {
          return option.value;
        }
      }
    }
    
    // Salary/compensation questions
    if (/salary|compensation|pay|rate|budget/i.test(questionText)) {
      for (const option of options) {
        if (/negotiable|market|competitive|open|flexible/i.test(option.text.toLowerCase())) {
          return option.value;
        }
      }
    }
    
    // Education level questions
    if (/education|degree|qualification|diploma/i.test(questionText)) {
      for (const option of options) {
        if (/bachelor|master|phd|university|college/i.test(option.text.toLowerCase())) {
          return option.value;
        }
      }
    }
    
    // Employment type questions
    if (/employment|job\s+type|contract|full\s+time|part\s+time/i.test(questionText)) {
      for (const option of options) {
        if (/full\s+time|permanent|regular/i.test(option.text.toLowerCase())) {
          return option.value;
        }
      }
    }
    
    // Location questions
    if (/location|city|state|country|where/i.test(questionText)) {
      for (const option of options) {
        if (/remote|anywhere|flexible|open/i.test(option.text.toLowerCase())) {
          return option.value;
        }
      }
    }
    
    // Default to first non-empty option
    const firstOption = options.find(opt => opt.value && opt.value !== '');
    if (firstOption) {
      return firstOption.value;
    }
  }
  
  // For checkboxes, determine if it should be checked
  if (type === 'checkbox') {
    const positivePatterns = [
      /authorized|eligible|citizen|permanent/i,
      /willing|agree|accept/i,
      /available|ready/i,
      /have\s+experience/i,
      /can\s+start/i,
      /confirm|acknowledge/i,
      /terms|conditions/i,
      /privacy|policy/i
    ];
    
    return positivePatterns.some(pattern => pattern.test(questionText)) ? 'yes' : 'no';
  }
  
  // For text fields, generate an answer using local processing
  if (type === 'textarea' || type === 'input' || type === 'contenteditable') {
    const { ok, answer } = await askForAnswer(label, pageContext);
    if (ok && answer) {
      return answer;
    }
  }
  
  // For date fields, provide reasonable defaults
  if (type === 'date') {
    if (/start|available|begin/i.test(questionText)) {
      // Return date 2 weeks from now
      const date = new Date();
      date.setDate(date.getDate() + 14);
      return date.toISOString().split('T')[0];
    }
    if (/birth|dob|date\s+of\s+birth/i.test(questionText)) {
      // Return a reasonable birth date (25 years ago)
      const date = new Date();
      date.setFullYear(date.getFullYear() - 25);
      return date.toISOString().split('T')[0];
    }
  }
  
  return '';
}

async function handleAutoFill() {
  const fields = findQuestionFields();
  if (!fields || fields.length === 0) return;
  const pageContext = collectPageContext();

  // Assign stable ids to fields for mapping
  fields.forEach((f, i) => {
    try { f.node.setAttribute('data-autofill-id', String(i)); } catch (_) {}
  });

  // Process each field locally
  for (const field of fields) {
    const answer = await generateAnswerForField(field, pageContext);
    if (answer) {
      const success = setFieldValue(field.node, answer, field.type);
      if (success) {
        field.node.setAttribute?.(FILLED_ATTR, '1');
        filledNodes.add(field.node);
        logDebug('Successfully filled field', { 
          label: field.label, 
          type: field.type, 
          answerLength: answer.length 
        });
      } else {
        logDebug('Failed to fill field', { label: field.label, type: field.type });
      }
    }
  }
}

// Listen for popup trigger
chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === 'TRIGGER_ANSWER') {
    handleAutoFill();
  }
  if (message?.type === 'ENABLE_DEBUG') {
    try { window.__INTERVIEW_AUTOFILL_DEBUG__ = true; localStorage.setItem('autofill_debug', '1'); } catch (_) {}
  }
});

// LinkedIn auto-apply functionality
async function checkAutoApplySettings() {
  try {
    const response = await new Promise((resolve) => 
      chrome.runtime.sendMessage({ type: 'GET_SETTINGS' }, resolve)
    );
    return response?.settings || {};
  } catch (error) {
    logDebug('Failed to get settings for auto-apply', error);
    return {};
  }
}

async function handleLinkedInAutoApply() {
  if (!isLinkedInHost()) return;
  
  const settings = await checkAutoApplySettings();
  if (!settings.linkedinAutoApply) return;
  
  // Only auto-apply on job detail pages
  if (!isLinkedInJobDetailPage()) return;
  
  const easyApplyButtons = findEasyApplyButtons();
  if (easyApplyButtons.length === 0) return;
  
  logDebug('Auto-applying to LinkedIn job');
  
  try {
    const result = await autoApplyToJob();
    if (result.success) {
      logDebug('Auto-apply successful', result);
    } else {
      logDebug('Auto-apply failed', result);
    }
  } catch (error) {
    logDebug('Auto-apply error', error);
  }
}

// Always auto-run and watch for dynamic fields
(function setupAutoFill() {
  // Skip certain pages that shouldn't be auto-filled
  const host = location.hostname;
  const path = location.pathname || '';
  
  // Skip certain domains/pages
  if (/(^|\.)(gemini\.google\.com|chatgpt\.com|claude\.ai)$/i.test(host)) return;
  
  // On LinkedIn, avoid feed and messaging surfaces
  if (isLinkedInHost()) {
    if (/^\/feed\b/.test(path) || /^\/messaging\b/.test(path)) return;
  }

  // Handle regular autofill on all sites
  handleAutoFill();
  
  // Handle LinkedIn auto-apply (LinkedIn-specific feature)
  if (isLinkedInHost()) {
    setTimeout(() => handleLinkedInAutoApply(), 2000);
  }
  
  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => {
      scheduled = false;
      handleAutoFill();
    }, 500);
  };
  
  try {
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'childList') {
          for (const n of m.addedNodes) {
            if (!(n instanceof Element)) continue;
            if (n.matches?.(QUESTION_SELECTORS.join(',')) || n.querySelector?.(QUESTION_SELECTORS.join(','))) {
              schedule();
              break;
            }
          }
        }
        if (m.type === 'attributes' && QUESTION_SELECTORS.some(sel => m.target?.matches?.(sel))) {
          schedule();
        }
      }
    });
    observer.observe(document.documentElement || document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['placeholder', 'aria-label', 'aria-labelledby', 'contenteditable', 'role', 'class']
    });
    logDebug('MutationObserver attached');
  } catch (_) {
    // ignore observer failures
  }

  // React to SPA navigations on all sites
  try {
    const rerun = () => {
      schedule();
      // Check for auto-apply on LinkedIn job pages (LinkedIn-specific)
      if (isLinkedInHost() && isLinkedInJobDetailPage()) {
        setTimeout(() => handleLinkedInAutoApply(), 1000);
      }
    };
    window.addEventListener('popstate', rerun, { passive: true });
    window.addEventListener('hashchange', rerun, { passive: true });
    const origPush = history.pushState;
    history.pushState = function() { origPush.apply(this, arguments); rerun(); };
    const origReplace = history.replaceState;
    history.replaceState = function() { origReplace.apply(this, arguments); rerun(); };
    logDebug('Navigation hooks installed');
  } catch (_) {}

  // LinkedIn-specific: re-run after step transitions (Next/Continue/Review/Submit)
  if (isLinkedInHost()) {
    try {
      document.addEventListener('click', (e) => {
        const t = e.target instanceof Element ? e.target : null;
        const b = t ? t.closest('button, [role="button"]') : null;
        if (!b) return;
        const txt = (b.innerText || b.ariaLabel || b.getAttribute?.('aria-label') || '').toLowerCase();
        if (/\b(next|continue|review|submit|apply)\b/.test(txt)) {
          setTimeout(() => handleAutoFill(), 450);
        }
      }, true);
      logDebug('LinkedIn step button hook installed');
    } catch (_) {}
  }
  
  // General form submission detection for all sites
  try {
    document.addEventListener('submit', (e) => {
      // Re-run autofill after form submissions to catch new fields
      setTimeout(() => handleAutoFill(), 300);
    }, true);
    logDebug('Form submission hook installed');
  } catch (_) {}
})();

// ------------------------------
// Local processing helpers
// ------------------------------

function collectQuestionLabels() {
  const fields = findQuestionFields();
  return fields.map(({ label }) => (label || '').toString());
}

// LinkedIn automation functions
async function saveQuestionsAndAnswers(questions, answers, jobDetails) {
  try {
    const data = {
      questions: questions.map((q, i) => ({
        question: q,
        answer: answers[i] || '',
        timestamp: Date.now()
      })),
      jobDetails,
      timestamp: Date.now()
    };
    
    await new Promise((resolve) => {
      chrome.runtime.sendMessage({ 
        type: 'SAVE_APPLICATION_DATA', 
        data 
      }, resolve);
    });
    
    logDebug('Saved application data', { questionsCount: questions.length, jobTitle: jobDetails?.title });
  } catch (error) {
    logDebug('Failed to save application data', error);
  }
}

async function getSavedAnswers(questions) {
  try {
    const response = await new Promise((resolve) => {
      chrome.runtime.sendMessage({ 
        type: 'GET_SAVED_ANSWERS', 
        questions 
      }, resolve);
    });
    
    return response?.answers || [];
  } catch (error) {
    logDebug('Failed to get saved answers', error);
    return [];
  }
}

async function autoApplyToJob() {
  if (!isLinkedInJobDetailPage()) {
    logDebug('Not on LinkedIn job detail page');
    return { success: false, error: 'Not on job detail page' };
  }
  
  const jobDetails = getJobDetails();
  if (!jobDetails?.title) {
    logDebug('Could not extract job details');
    return { success: false, error: 'Could not extract job details' };
  }
  
  const easyApplyButtons = findEasyApplyButtons();
  if (easyApplyButtons.length === 0) {
    logDebug('No Easy Apply buttons found');
    return { success: false, error: 'No Easy Apply buttons found' };
  }
  
  try {
    // Click the first Easy Apply button
    const button = easyApplyButtons[0];
    button.click();
    logDebug('Clicked Easy Apply button');
    
    // Wait for the application modal to appear
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Check if we're in the application flow
    const isInApplicationFlow = document.querySelector('.jobs-easy-apply-modal, .jobs-apply-form, .jobs-apply-page');
    if (!isInApplicationFlow) {
      return { success: false, error: 'Application modal did not appear' };
    }
    
    // Find and fill questions
    const fields = findQuestionFields();
    if (fields.length === 0) {
      logDebug('No question fields found in application');
      return { success: true, message: 'No questions to fill' };
    }
    
    const questions = fields.map(f => f.label);
    const savedAnswers = await getSavedAnswers(questions);
    
    // Fill fields with saved answers or generate new ones
    const answers = [];
    for (let i = 0; i < fields.length; i++) {
      const field = fields[i];
      let answer = savedAnswers[i] || '';
      
      if (!answer) {
        // Generate new answer based on field type
        answer = await generateAnswerForField(field, collectPageContext());
      }
      
      if (answer) {
        const success = setFieldValue(field.node, answer, field.type);
        if (success) {
          field.node.setAttribute?.(FILLED_ATTR, '1');
          filledNodes.add(field.node);
          answers.push(answer);
        } else {
          answers.push('');
        }
      } else {
        answers.push('');
      }
    }
    
    // Save questions and answers
    await saveQuestionsAndAnswers(questions, answers, jobDetails);
    
    return { 
      success: true, 
      message: `Filled ${answers.filter(a => a).length} out of ${questions.length} questions`,
      questionsCount: questions.length,
      filledCount: answers.filter(a => a).length
    };
    
  } catch (error) {
    logDebug('Error during auto-apply', error);
    return { success: false, error: String(error?.message || error) };
  }
}

async function scanJobsPage() {
  if (!isLinkedInJobsPage()) {
    return { success: false, error: 'Not on LinkedIn jobs page' };
  }
  
  const easyApplyButtons = findEasyApplyButtons();
  const jobs = [];
  
  // Extract job information from the current page
  const jobCards = document.querySelectorAll('.jobs-search-results__list-item, .job-card-container');
  
  for (const card of jobCards) {
    const titleEl = card.querySelector('.job-card-list__title, .job-card-container__link');
    const companyEl = card.querySelector('.job-card-container__primary-description, .job-card-container__metadata-item');
    const locationEl = card.querySelector('.job-card-container__metadata-item:last-child');
    const easyApplyEl = card.querySelector('button[aria-label*="Easy Apply"], button[aria-label*="Easy apply"]');
    
    if (titleEl && easyApplyEl) {
      jobs.push({
        title: titleEl.innerText?.trim(),
        company: companyEl?.innerText?.trim(),
        location: locationEl?.innerText?.trim(),
        hasEasyApply: true,
        url: titleEl.href
      });
    }
  }
  
  return {
    success: true,
    jobs: jobs,
    easyApplyCount: easyApplyButtons.length
  };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const { type } = message || {};
  if (type === 'COLLECT_FIELDS') {
    try {
      const labels = collectQuestionLabels();
      const pageContext = collectPageContext();
      sendResponse({ ok: true, labels, pageContext });
    } catch (error) {
      sendResponse({ ok: false, error: String(error?.message || error) });
    }
    return true;
  }
  if (type === 'AUTO_APPLY_JOB') {
    (async () => {
      try {
        const result = await autoApplyToJob();
        sendResponse({ ok: true, result });
      } catch (error) {
        sendResponse({ ok: false, error: String(error?.message || error) });
      }
    })();
    return true;
  }
  if (type === 'SCAN_JOBS_PAGE') {
    (async () => {
      try {
        const result = await scanJobsPage();
        sendResponse({ ok: true, result });
      } catch (error) {
        sendResponse({ ok: false, error: String(error?.message || error) });
      }
    })();
    return true;
  }
});
