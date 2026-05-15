const express = require('express');
const cors = require('cors');
const multer = require('multer');
const dotenv = require('dotenv');
const os = require('os');
const fs = require('fs');
const mongoose = require('mongoose');
const Tesseract = require('tesseract.js'); 
const { ChatGroq } = require("@langchain/groq");
const { RecursiveCharacterTextSplitter } = require("@langchain/textsplitters");
const { PDFLoader } = require("@langchain/community/document_loaders/fs/pdf");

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

// const PslDraft = mongoose.model('PslDraft', editSchema, 'psl_draft_edits');
const PslDraft = mongoose.models.PslDraft || mongoose.model('PslDraft', editSchema, 'psl_draft_edits');
//const upload = multer({ dest: 'uploads/' });
const upload = multer({ dest: os.tmpdir() });

const llm = new ChatGroq({
  apiKey: process.env.GROQ_API_KEY,
  model: "llama-3.1-8b-instant", 
});

// Task 1 & 2: Smart Routing (PDF vs Image for OCR)
app.post('/api/upload', upload.single('document'), async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    
    try {
        const fileMimeType = req.file.mimetype;
        let extractedText = "";

        // BRANCH A: Handle Standard PDFs
        if (fileMimeType === 'application/pdf') {
            console.log("📄 PDF Detected. Extracting text...");
            const loader = new PDFLoader(req.file.path);
            const docs = await loader.load();
            extractedText = docs.map((doc, index) => {
                const pageNum = doc.metadata.loc?.pageNumber || (index + 1);
                return `[DOCUMENT_PAGE: ${pageNum}]\n${doc.pageContent}`;
            }).join("\n\n");
        } 
        // BRANCH B: Handle Scanned Images via OCR
        else if (fileMimeType.startsWith('image/')) {
            console.log("🔍 Image Detected. Running OCR...");
            const { data: { text } } = await Tesseract.recognize(req.file.path, 'eng');
            extractedText = `[SOURCE: SCANNED_IMAGE]\n${text}`;
        } 
        else {
            throw new Error("Unsupported file format");
        }

        if (!extractedText || extractedText.trim().length < 10) {
            throw new Error("No readable text found in document.");
        }

        const splitter = new RecursiveCharacterTextSplitter({
            chunkSize: 1200,   
            chunkOverlap: 250, 
        });

        const chunks = await splitter.splitText(extractedText);
        console.log(`✅ Successfully processed into ${chunks.length} grounded chunks.`);
        
        fs.unlinkSync(req.file.path);
        
        res.json({ 
            message: 'File processed successfully', 
            extractedText: extractedText 
        });
        
    } catch (error) {
        if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
        console.error('Error processing document:', error);
        res.status(500).json({ error: 'Failed to process document' });
    }
});

app.post('/api/generate-draft', async (req, res) => {
    const { context } = req.body;
    if (!context) return res.status(400).json({ error: "No context provided" });

    try {
        const pastEdits = await PslDraft.find().sort({ timestamp: -1 }).limit(3);
        
        let learningContext = "";
        if (pastEdits.length > 0) {
            learningContext = "[STYLE EXAMPLES - DO NOT COPY CONTENT]\nAnalyze the tone, formatting, and structure of these previous edits. Apply ONLY the style to the new document. DO NOT use any facts, names, or data from these examples:\n";
            pastEdits.forEach((edit) => {
                learningContext += `Format Example: ${edit.editedDraft}\n---\n`;
            });
        }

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
${context.substring(0, 8000)}`;

        const response = await llm.invoke(prompt);
        let finalDraft = response.content;

        const markers = ["**TITLE:", "TITLE:"];
        let startIndex = -1;
        for (const marker of markers) {
            const index = finalDraft.indexOf(marker);
            if (index !== -1 && (startIndex === -1 || index < startIndex)) startIndex = index;
        }
        if (startIndex !== -1) finalDraft = finalDraft.substring(startIndex);

        res.json({ draft: finalDraft });

    } catch (error) {
        console.error("Draft generation error:", error);
        res.status(500).json({ error: "Failed to generate draft" });
    }
});

app.post('/api/save-edit', async (req, res) => {
    const { originalDraft, editedDraft } = req.body;
    try {
        const newEdit = new PslDraft({ originalDraft, editedDraft });
        await newEdit.save();
        res.json({ message: "Success! AI will learn from this update." });
    } catch (error) {
        console.error("Error saving edit:", error);
        res.status(500).json({ error: "Failed to save edit" });
    }
});


app.get('/', (req, res) => {
  res.send('Hello! The server is running successfully.');
});

app.listen(PORT, () => console.log(`🚀 PSL AI Server Active on Port ${PORT}`));

module.exports = app;