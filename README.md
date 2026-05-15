# PSL AI Legal Engineering: Drafting Assistant
## Technical Documentation & Architecture Report

**Assessment Submission:** Eshtiaque Ahmed


## 1. Project Overview
This project is an AI-powered Legal Document Drafting Assistant designed for **Pearson Specter Litt**. The system is built to ingest messy, unstructured legal-style documents (PDFs, scanned images, handwritten notes), extract usable information via OCR, and generate structured draft outputs (e.g., case summaries, contracts). Crucially, the system grounds all drafts in the source material and improves over time by learning from operator edits.

## 2. Fulfillment of Task Requirements

| Task | Requirement | Implementation Status |
| :--- | :--- | :--- |
| **Task 1: Document Processing** | Handle messy inputs (PDFs, Images), perform OCR, extract usable text. | ✅ **Integrated `Tesseract.js` (for noisy/scanned images) and `PDF-Parse` (for digital PDFs)**. The system successfully extracts raw text and passes it cleanly downstream. |
| **Task 2: Grounded Retrieval** | Anchor generation to source material; make evidence inspectable. | ✅ **100% Grounded Output**. The Groq/Llama-3 engine is prompted strictly to cite sources using `[Source: DOCUMENT_PAGE: X]` or `[Source: Scanned Image]`. Unsupported generation (hallucination) is controlled via strict prompt guardrails. |
| **Task 3: Draft Generation** | Generate a well-structured, relevant, first-pass draft based on retrieved evidence. | ✅ **Professional Legal Tone**. The system outputs a structured draft (Title, Overview, Key Details, Actions/Deadlines). The UI highlights citations in green, proving inspectability. |
| **Task 4: Improvement from Edits** | Capture operator edits, extract a reusable pattern, and improve future drafts. | ✅ **Active Learning Loop (MongoDB)**. When an operator edits a draft and saves it, the system stores the styling, formatting, and structural preferences. These past edits are injected into future prompts as "Style Examples," teaching the AI to adapt without hallucinating past content. |

## 3. Architecture Overview

The system is built as a decoupled Client-Server architecture to ensure modularity and scalability:

### Frontend (React.js)
* **Role:** Operator interface for document upload, draft review, and style editing.
* **State Management:** React Hooks (`useState`/`useEffect`).
* **UI/UX:** Tailwind-inspired styling, `react-hot-toast` for notifications, and `react-markdown` with custom regex to visually isolate and highlight legal citations.

### Backend (Node.js/Express)
* **Role:** API gateway, OCR processing, and LLM orchestration.
* **OCR Engine:** `Tesseract.js` & `pdf-parse`.
* **Intelligence Layer:** **Groq API (Llama-3-70B)**. Chosen for its extremely low latency, which is critical for real-time drafting workflows.
* **Database Layer:** **MongoDB Atlas** (Mongoose ORM). Handles the persistence of operator edits to enable continuous style learning (Task 4).

## 4. Assumptions & Trade-offs

* **Trade-off: Server-Side JS OCR vs. Python Microservice:** I prioritized running OCR (`Tesseract.js`) directly within the Node.js backend. While a dedicated Python microservice (using `easyocr` or `pytesseract`) might offer marginally better edge-case handling, keeping the entire backend in Node.js ensures the system is portable, easy for reviewers to run locally, and avoids complex Docker/Python dependency setups (`node-gyp` issues).

* **Trade-off: Serverless (Vercel) vs. Dedicated VPS:** For this MVP, Vercel was used for deployment. However, Vercel’s **10-second execution limit** for Hobby plans is a significant constraint for compute-heavy OCR and LLM tasks. To mitigate this, I optimized the context window and implemented CDN-based Tesseract cores. In a production environment, I would architecture this using an **Asynchronous Task Queue (e.g., BullMQ or AWS Lambda with SQS)** to handle long-running document processing without blocking the client request.

* **Trade-off: CDN-based OCR Assets:** Due to Vercel's read-only file system and WASM execution limits, the system is configured to load Tesseract worker scripts and language data via **CDN (jsdelivr)**. This ensures stability in serverless environments but introduces a dependency on external network availability for the OCR engine to initialize during the cold start.

* **Assumption: Style Over Content:** For the "Improvement from Operator Edits" feature, the system assumes the operator is editing for *style, structure, and tone* rather than adding brand new external facts. The prompt specifically instructs the AI to learn the format from past edits but pull facts *only* from the current document.

* **Assumption: Edit History Limit:** To manage token context limits and prevent prompt bloat, the system retrieves only the most recent user edits to define the current preferred style. This ensures the prompt remains focused and cost-effective while still capturing the user's latest aesthetic preferences.

## 5. Evaluation Approach & Results

The system was evaluated against various inputs:
1.  **Digital PDF (e.g., Contract Agreement):** Extracted text perfectly, generated a highly structured summary, and correctly cited specific pages (e.g., `[Source: DOCUMENT_PAGE: 2]`).
2.  **Scanned Image/Handwritten Notes:** Handled basic OCR successfully.
3.  **Hallucination Check:** Tested with random data. The strict anti-hallucination prompt successfully forced the model to rely only on the provided text, mitigating unsupported claims.
4.  **Edit Loop Validation:** Edited a draft to use specific bullet points. The subsequent generated draft successfully adopted the new bullet-point style while using facts from the new document.

## 6. Sample Inputs & Outputs
*Sample documents (PDFs and Images) are included in the `/sample_docs` folder of this repository for testing.*

## 7. How to Run Locally

### Prerequisites
* Node.js (v18+)
* MongoDB Atlas (or local MongoDB URI)
* Groq API Key

### Setup Steps
```bash
# 1. Clone the repository
git clone https://github.com/Eshtiaque-Ahmed/psl-legal-ai.git

# 2. Install Backend Dependencies
cd server
npm install

# 3. Configure Environment Variables
# Create a .env file in the /server directory and add:
PORT=5000
MONGO_URI=your_mongodb_connection_string
GROQ_API_KEY=your_groq_api_key

# 4. Start the Backend Server
node server.js

# 5. Install Frontend Dependencies and Start
cd ../frontend
npm install
npm start
```

## 8. Future Improvements
* **Individual User Personalization:** Currently, style learning is global. In a production environment, edits would be tied to specific user authentication (`userId`), allowing personalized style profiles for different operators.
* **Vector Database Retrieval (Advanced RAG):** For processing hundreds of pages, integrating a vector database (like Pinecone) to chunk and retrieve specific clauses before generation would improve scalability.

##
<p align="center">
  <img src="sample_docs/readme1.png" width="45%" />
  <img src="sample_docs/readme2.png" width="45%" />
</p>

##