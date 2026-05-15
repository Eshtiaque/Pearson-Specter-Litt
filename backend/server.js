const express = require('express');
const cors = require('cors');
const multer = require('multer');
const dotenv = require('dotenv');
const os = require('os');
const fs = require('fs');
const mongoose = require('mongoose');
const { createWorker } = require('tesseract.js'); // Tesseract fix
const pdf = require('pdf-parse'); // Direct PDF parsing fix
const { ChatGroq } = require("@langchain/groq");
const { RecursiveCharacterTextSplitter } = require("@langchain/textsplitters");

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// MongoDB Connection
mongoose.connect(process.env.MONGO_URI)
    .then(() => console.log('✅ MongoDB Connected successfully!'))
    .catch(err => console.error('❌ MongoDB Connection Error:', err));

const editSchema = new mongoose.Schema({
    originalDraft: String,
    editedDraft: String,
    timestamp: { type: Date, default: Date.now }
});

const PslDraft = mongoose.models.PslDraft || mongoose.model('PslDraft', editSchema, 'psl_draft_edits');
const upload = multer({ dest: os.tmpdir() });

const llm = new ChatGroq({
  apiKey: process.env.GROQ_API_KEY,
  model: "llama-3.1-8b-instant", 
});

// --- Fix 1: Tesseract for Vercel (using CDN) ---
async function performOCR(filePath) {
    const worker = await createWorker('eng', 1, {
        workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@v5.0.0/dist/worker.min.js',
        langPath: 'https://tessdata.projectnaptha.com/4.0.0',
        corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@v5.0.0/tesseract-core.wasm.js',
    });
    const { data: { text } } = await worker.recognize(filePath);
    await worker.terminate();
    return text;
}

app.post('/api/upload', upload.single('document'), async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    
    try {
        const fileMimeType = req.file.mimetype;
        let extractedText = "";

        if (fileMimeType === 'application/pdf') {
            console.log("📄 PDF Detected...");
            const dataBuffer = fs.readFileSync(req.file.path);
            const data = await pdf(dataBuffer); // Direct Fix for pdf-parse
            extractedText = `[SOURCE: PDF]\n${data.text}`;
        } 
        else if (fileMimeType.startsWith('image/')) {
            console.log("🔍 Image Detected. Running OCR...");
            extractedText = await performOCR(req.file.path); // Tesseract Fix
            extractedText = `[SOURCE: SCANNED_IMAGE]\n${extractedText}`;
        } 

        if (!extractedText || extractedText.trim().length < 5) {
            throw new Error("No readable text found.");
        }

        const splitter = new RecursiveCharacterTextSplitter({
            chunkSize: 1000,   
            chunkOverlap: 200, 
        });

        const chunks = await splitter.splitText(extractedText);
        if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
        
        res.json({ message: 'Success', extractedText: extractedText });
        
    } catch (error) {
        if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
        res.status(500).json({ error: 'Failed to process document' });
    }
});

app.post('/api/generate-draft', async (req, res) => {
    const { context } = req.body;
    if (!context) return res.status(400).json({ error: "No context" });

    try {
        const pastEdits = await PslDraft.find().sort({ timestamp: -1 }).limit(3);
        let learningContext = "";
        if (pastEdits.length > 0) {
            learningContext = "[STYLE EXAMPLES - DO NOT COPY CONTENT]\n";
            pastEdits.forEach((edit) => {
                learningContext += `Format Example: ${edit.editedDraft}\n---\n`;
            });
        }

        // --- Your Professional Prompt Kept Intact ---
        const prompt = `You are a Senior AI Engineer at Pearson Specter Litt. 
Summarize the provided "Document Content" using strictly grounded evidence.

[STRICT INSTRUCTIONS]
1. SEPARATE STYLE FROM CONTENT: 
   - Use the [STYLE EXAMPLES] strictly to understand the user's preferred formatting, bullet point style, and professional tone.
   - Extract ALL facts, summaries, and data ONLY from the [DOCUMENT CONTENT]. NEVER copy information from the style examples.

2. GROUNDING & CITATIONS: 
   - Every fact MUST include a reference to its source in brackets, e.g., (Source: Page 1) or (Source: Scanned Image).
   - Use ONLY the [DOCUMENT_PAGE: X] or [SOURCE: SCANNED_IMAGE] markers provided in the context. DO NOT invent page numbers.
   - CRITICAL PLACEMENT: You MUST place the citation at the very end of EVERY SINGLE bullet point and EVERY SINGLE sentence that contains a fact. Do not group citations together.
   - EXAMPLE FORMAT: 
     * The contract term is 24 months (Source: Page 2).
     * Rent is due on the 5th of every month (Source: Page 4).

3. FORMATTING:
   - **TITLE:** [Dynamic Title]
   - **OVERVIEW:** [2-3 sentences. Each sentence MUST end with its source citation]
   - **KEY DETAILS:** [Bulleted points. EVERY single bullet point MUST end with its source citation]
   - **ACTIONS/DEADLINES:** [Specific steps found in document. EVERY step MUST end with a citation]   

4. ANTI-HALLUCINATION PROTOCOL:
   - If the [DOCUMENT CONTENT] contains mostly unreadable gibberish or math equations, output exactly: "**TITLE:** OCR Failure\n**OVERVIEW:** The document could not be accurately extracted. No draft generated."

[LEARNING CONTEXT]
${learningContext}

[DOCUMENT CONTENT]
${context.substring(0, 5000)}`; // Slightly reduced to 5000 for speed

        const response = await llm.invoke(prompt);
        res.json({ draft: response.content });

    } catch (error) {
        res.status(500).json({ error: "Failed to generate draft" });
    }
});

// ... (save-edit route stays same)
app.post('/api/save-edit', async (req, res) => {
    const { originalDraft, editedDraft } = req.body;
    try {
        const newEdit = new PslDraft({ originalDraft, editedDraft });
        await newEdit.save();
        res.json({ message: "Success!" });
    } catch (error) { res.status(500).json({ error: "Failed" }); }
});

app.get('/', (req, res) => res.send('Server is active!'));
app.listen(PORT, () => console.log(`🚀 Port ${PORT}`));
module.exports = app;