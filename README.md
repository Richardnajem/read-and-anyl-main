# LinkedIn Job Automation & Interview Autofill

A comprehensive Chrome extension that automates LinkedIn job applications and provides intelligent interview question answering. The extension includes both a Python CLI for resume analysis and a powerful browser extension for LinkedIn automation.

## 🚀 Features

### LinkedIn Automation
- **Auto-apply to Easy Apply jobs** - Automatically detects and applies to LinkedIn Easy Apply positions
- **Smart question filling** - Uses your resume to generate contextual answers to application questions
- **Question bank** - Saves and reuses answers from previous applications
- **Application history** - Tracks all your job applications with questions and answers
- **Job scanning** - Scans LinkedIn job pages to find Easy Apply opportunities

### Interview Question Autofill
- **Resume-based answers** - Generates answers using your uploaded resume content
- **Local processing** - No API keys required, works entirely offline
- **Gemini integration** - Optional integration with Gemini for enhanced answer generation
- **Multi-site support** - Works on various job application sites, not just LinkedIn

### Python CLI
- **Resume parsing** - Extracts and analyzes resume content
- **Question generation** - Creates interview questions based on resume gaps
- **Local LLM support** - Works with Ollama for local AI processing
- **Export capabilities** - Generates structured output for further processing

## 🛠️ Installation

### Chrome Extension

1. **Download/Clone** this repository
2. **Open Chrome** and navigate to `chrome://extensions`
3. **Enable Developer mode** (toggle in top right)
4. **Click "Load unpacked"** and select the repository root directory
5. **Configure the extension**:
   - Click the extension icon and go to "Settings"
   - Paste your resume text in the Options page
   - Set your professional persona and preferences

### Python CLI (Optional)

1. **Create a virtual environment**:
   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   ```

2. **Install dependencies**:
   ```bash
   pip install -r requirements.txt
   ```

3. **Run the CLI**:
   ```bash
   python -m resume_cli --resume path/to/resume.pdf --questions sample_questions.yaml --out output
   ```

## 📖 Usage

### LinkedIn Job Automation

1. **Navigate to LinkedIn Jobs** - Go to any LinkedIn job listing or jobs search page
2. **Enable automation** - Open the extension popup and toggle "Auto-apply to Easy Apply jobs"
3. **Configure settings** - Set your preferences in the Settings tab
4. **Apply automatically** - The extension will:
   - Detect Easy Apply buttons
   - Click to start applications
   - Fill questions using your resume
   - Save questions and answers for future use

### Manual Application Assistance

1. **On any job application page** - Open the extension popup
2. **Click "Draft & Fill Answers"** - The extension will:
   - Detect question fields on the page
   - Generate answers based on your resume
   - Fill the fields automatically
3. **Review and submit** - Check the answers and submit your application

### Question Bank & History

- **View application history** - See all your previous applications in the History tab
- **Browse question bank** - Review saved questions and answers
- **Clear data** - Remove all saved data if needed

## ⚙️ Configuration

### Extension Settings

- **Resume Text** - Paste your complete resume for answer generation
- **Professional Persona** - Set your role, tone, and additional guidance
- **Auto-apply Settings** - Configure automatic application behavior
- **Site-specific Settings** - Enable/disable features per website

### LinkedIn-Specific Features

- **Auto-apply Mode** - Automatically apply to Easy Apply jobs
- **Auto-fill Questions** - Automatically fill application questions
- **Question Similarity Matching** - Reuse answers for similar questions
- **Application Tracking** - Keep track of all applications

## 🔧 Advanced Features

### Question Similarity Matching

The extension uses intelligent matching to reuse answers:
- **70% similarity threshold** - Questions are matched based on content similarity
- **Best answer selection** - Longer, more detailed answers are preferred
- **Context awareness** - Considers job context when matching questions

### Resume-Based Answer Generation

- **Keyword extraction** - Identifies relevant skills and experiences
- **Context matching** - Matches resume content to question requirements
- **Metric highlighting** - Emphasizes quantifiable achievements
- **STAR method** - Structures answers using Situation-Task-Action-Result format

### Gemini Integration (Optional)

- **No API keys required** - Uses Gemini web interface directly
- **Batch processing** - Handles multiple questions efficiently
- **Automatic prompt generation** - Creates optimized prompts for better results
- **Response extraction** - Automatically extracts and formats answers

## 📊 Data Storage

### Application History
- **Job details** - Title, company, location, URL
- **Questions and answers** - Complete application data
- **Timestamps** - When applications were submitted
- **Status tracking** - Application progress and outcomes

### Question Bank
- **Question-answer pairs** - Reusable content for future applications
- **Similarity matching** - Intelligent question grouping
- **Quality scoring** - Tracks answer quality and effectiveness

## 🛡️ Privacy & Security

- **Local processing** - All data processing happens locally
- **No external APIs** - No data sent to external services (except optional Gemini)
- **Chrome storage** - Data stored securely in Chrome's extension storage
- **User control** - Full control over data retention and deletion

## 🚨 Important Notes

- **LinkedIn Terms of Service** - Use responsibly and in accordance with LinkedIn's ToS
- **Rate limiting** - The extension includes delays to avoid overwhelming LinkedIn's servers
- **Manual review** - Always review auto-filled answers before submitting
- **CAPTCHA handling** - The extension cannot bypass CAPTCHAs or security measures
- **Login requirements** - You must be logged into LinkedIn for the extension to work

## 🔄 Updates & Maintenance

- **Automatic updates** - The extension will update when you reload it
- **Data migration** - Settings and history are preserved across updates
- **Backup recommendations** - Export your question bank periodically
- **Troubleshooting** - Check the browser console for debug information

## 📝 License

This project is open source. Please use responsibly and in accordance with all applicable terms of service.

## 🤝 Contributing

Contributions are welcome! Please feel free to submit issues, feature requests, or pull requests.

## ⚠️ Disclaimer

This tool is for educational and productivity purposes. Users are responsible for ensuring their use complies with LinkedIn's Terms of Service and all applicable laws and regulations. The developers are not responsible for any misuse of this tool.
