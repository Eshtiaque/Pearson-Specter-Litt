import { useState } from 'react';
import axios from 'axios';
import ReactMarkdown from 'react-markdown';
import { Toaster, toast } from 'react-hot-toast'; 

function App() {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [extractedData, setExtractedData] = useState(null);
  const [message, setMessage] = useState('');
  const [statusType, setStatusType] = useState(''); 
  const [originalDraft, setOriginalDraft] = useState('');
  const [draft, setDraft] = useState('');
  const [generatingDraft, setGeneratingDraft] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [copied, setCopied] = useState(false);


 

  const handleFileChange = (e) => {
    if (e.target.files[0]) {
      setFile(e.target.files[0]);
      setMessage('');
    }
  };

  
  const handleRemoveFile = () => {
    setFile(null);
    setExtractedData(null);
    setMessage('');
    setDraft('');
    setOriginalDraft('');
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) return;

    const formData = new FormData();
    formData.append('document', file);
    setLoading(true);
    setMessage('Analyzing document structure...');
    setStatusType('info');

    try {
      const response = await axios.post('https://pearson-specter-litt-six.vercel.app/api/upload', formData);
      setExtractedData(response.data);
      setMessage('Document processed successfully!');
      setStatusType('success');
      toast.success('Document uploaded and analyzed!'); 
    } catch (err) {
      console.error(err);
      setMessage('Failed to process document. Please try again.');
      setStatusType('error');
      toast.error('Failed to process document!'); 
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateDraft = async () => {
    if (!extractedData?.extractedText) return;
    setGeneratingDraft(true);
    try {
      const response = await axios.post('https://pearson-specter-litt-six.vercel.app/api/generate-draft', {
        context: extractedData.extractedText
      });
      setOriginalDraft(response.data.draft);
      setDraft(response.data.draft);
      setIsEditing(false);
      toast.success('AI Draft generated successfully!'); 
    } catch (err) {
      console.error(err);
      toast.error('AI could not generate a draft.'); 
    } finally {
      setGeneratingDraft(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(draft);
    setCopied(true);
    toast.success('Copied to clipboard!'); 
    setTimeout(() => setCopied(false), 2000);
  };

  //just for testing, to see the copied state in action
   console.log(copied);
  

  const handleSaveEdit = async () => {
    if (originalDraft === draft) {
      toast.error("No changes detected."); 
      return;
    }
    setSavingEdit(true);
    try {
      await axios.post('https://pearson-specter-litt-six.vercel.app/api/save-edit', { 
        originalDraft, 
        editedDraft: draft 
      });
      toast.success("Style Saved! AI has learned from your edit."); 
      setOriginalDraft(draft);
      setIsEditing(false);
    } catch (err) {
      console.error(err);
      toast.error('Failed to save style.'); 
    } finally {
      setSavingEdit(false);
    }
  };

  // citation highlight function 
  const formatDraftForCitations = (text) => {
    return text.replace(/(\[Source:.*?\]|\[DOCUMENT_PAGE:.*?\])/gi, '[$1](#citation)');
  };

  return (
    <div style={styles.container}>
      {/* Toaster Component  */}
      <Toaster 
        position="top-center" 
        toastOptions={{ 
          style: { background: '#1a1a1a', color: '#ffffff', fontSize: '14px', fontWeight: 'bold' } 
        }} 
      />
      
      {/* LEFT SIDEBAR */}
      <div style={styles.sidebar}>
        <div style={styles.brand}>
          <div style={styles.logoBox}>PSL</div>
          <div>
            <h2 style={styles.brandTitle}>Pearson Specter Litt</h2>
            <p style={styles.brandSubtitle}>AI Legal Engineering</p>
          </div>
        </div>

        <div style={styles.scrollArea}>
          <div style={styles.section}>
            <label style={styles.label}>Source Document</label>
            
            {!file ? (
              <div style={styles.uploadCard}>
                <div style={styles.iconCircle}>📤</div>
                <input type="file" onChange={handleFileChange} accept=".pdf, image/png, image/jpeg, image/jpg" style={styles.fileInput} />
                <p style={{fontSize: '12px', color: '#9ca3af'}}>Upload PDF or Image (JPG/PNG)</p>
              </div>
            ) : (
              <div style={styles.fileBox}>
                <div style={{display: 'flex', alignItems: 'center', gap: '10px'}}>
                  <span style={{fontSize: '20px'}}>{file.type.includes('image') ? '🖼️' : '📄'}</span>
                  <div style={{overflow: 'hidden'}}>
                    <p style={styles.fileName}>{file.name}</p>
                    <p style={{fontSize: '10px', color: '#6b7280'}}>{(file.size / 1024).toFixed(1)} KB</p>
                  </div>
                </div>
                <button onClick={handleRemoveFile} style={styles.removeBtn}>✕</button>
              </div>
            )}

            {file && !extractedData && (
              <button 
                onClick={handleUpload} 
                disabled={loading}
                style={{...styles.primaryBtn, marginTop: '15px'}}
              >
                {loading ? 'Processing...' : 'Analyze Document'}
              </button>
            )}
            
            {message && (
              <div style={{...styles.statusMsg, color: statusType === 'success' ? '#1a1a1a' : '#ef4444'}}>
                {statusType === 'success' ? '✅ ' : '⚠️ '}{message}
              </div>
            )}
          </div>

          {extractedData && (
            <div style={styles.section}>
              <label style={styles.label}>Intelligence Actions</label>
              <button onClick={handleGenerateDraft} disabled={generatingDraft} style={styles.magicBtn}>
                ✨ {generatingDraft ? 'AI is Drafting...' : 'Generate AI Draft'}
              </button>
              <p style={styles.hintText}>AI will use your history to match your style.</p>
            </div>
          )}
        </div>

        <div style={styles.sidebarFooter}>
          Status: <span style={{ color: '#1a1a1a', fontWeight: 'bold' }}>● Online</span>
        </div>
      </div>

      {/* RIGHT SIDE */}
      <div style={styles.mainContent}>
        <div style={styles.editorContainer}>
          {!draft ? (
            <div style={styles.emptyState}>
              <div style={{fontSize: '60px'}}>📄</div>
              <h3 style={{ color: '#374151', marginTop: '20px' }}>Ready for Drafting</h3>
              <p style={{ color: '#9ca3af' }}>Upload a PDF or Image to begin the AI summary process.</p>
            </div>
          ) : (
            <div style={styles.paper}>
              <div style={styles.paperHeader}>
                <div style={{display: 'flex', gap: '10px', alignItems: 'center'}}>
                  <div style={styles.badge}>{isEditing ? 'Editing Mode' : 'AI Draft Preview'}</div>
                </div>
                
                <div style={{display: 'flex', gap: '10px'}}>
                  <button onClick={handleCopy} style={styles.iconBtn} title="Copy to clipboard">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                  </button>
                  <button onClick={() => setIsEditing(!isEditing)} style={styles.toggleBtn}>
                    {isEditing ? '👁️ Preview' : '✏️ Edit Style'}
                  </button>
                </div>
              </div>

              <div style={styles.contentArea}>
                {isEditing ? (
                  <textarea 
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    style={styles.textarea}
                  />
                ) : (
                  <div className="prose-container" style={styles.markdownView}>
                    <ReactMarkdown
                      components={{
                        // eslint-disable-next-line no-unused-vars
                        a: ({ node, ...props }) =>
                          props.href === '#citation' ? (
                            <span style={{ color: '#10b981', fontWeight: 'bold', backgroundColor: '#ecfdf5', padding: '2px 6px', borderRadius: '4px', fontSize: '13px', marginLeft: '4px' }}>
                              {props.children}
                            </span>
                          ) : (
                            <a {...props} />
                          ),
                      }}
                    >
                      {formatDraftForCitations(draft)}
                    </ReactMarkdown>
                  </div>
                )}
              </div>

              {isEditing && (
                <div style={styles.paperFooter}>
                  <button onClick={handleSaveEdit} disabled={savingEdit} style={styles.saveBtn}>
                    💾 {savingEdit ? 'Learning...' : 'Save & Teach AI'}
                  </button>
                  <span style={styles.footerNote}>Updates your personal style model.</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <style>{`
        .prose-container h1 { font-size: 1.8rem; font-weight: 800; color: #000000; margin-bottom: 1.5rem; border-bottom: 2px solid #f3f4f6; padding-bottom: 0.5rem; }
        .prose-container h2 { font-size: 1.4rem; font-weight: 700; color: #000000; margin-top: 2rem; margin-bottom: 1rem; }
        .prose-container h3 { font-size: 1.2rem; font-weight: 700; color: #000000; margin-top: 1.5rem; }
        .prose-container p { margin-bottom: 1.2rem; color: #000000; font-size: 1.05rem; line-height: 1.7; }
        .prose-container ul { margin-bottom: 1.5rem; padding-left: 1.5rem; color: #000000; }
        .prose-container li { margin-bottom: 0.6rem; color: #000000; font-weight: 500; }
        .prose-container strong { color: #000000; font-weight: 800; }
      `}</style>
    </div>
  );
}

const styles = {
  container: { display: 'flex', height: '100vh', backgroundColor: '#f9fafb', fontFamily: '"Inter", sans-serif' },
  sidebar: { width: '400px', backgroundColor: '#ffffff', borderRight: '1px solid #e5e7eb', display: 'flex', flexDirection: 'column', padding: '32px' },
  brand: { display: 'flex', alignItems: 'center', marginBottom: '40px', gap: '12px' },
  logoBox: { backgroundColor: '#1a1a1a', color: '#fff', padding: '8px', borderRadius: '8px', fontWeight: 'bold', fontSize: '14px' },
  brandTitle: { fontSize: '18px', fontWeight: '700', color: '#111827', margin: 0 },
  brandSubtitle: { fontSize: '12px', color: '#6b7280', margin: 0 },
  scrollArea: { flex: 1, overflowY: 'auto' },
  section: { marginBottom: '32px' },
  label: { display: 'block', fontSize: '11px', fontWeight: '700', color: '#9ca3af', textTransform: 'uppercase', marginBottom: '12px', letterSpacing: '1px' },
  uploadCard: { border: '2px dashed #e5e7eb', padding: '30px 20px', borderRadius: '16px', textAlign: 'center', backgroundColor: '#fafafa' },
  iconCircle: { fontSize: '24px', marginBottom: '10px' },
  fileInput: { fontSize: '11px', width: '100%', marginBottom: '10px' },
  fileBox: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '15px', backgroundColor: '#f3f4f6', borderRadius: '12px', border: '1px solid #e5e7eb' },
  fileName: { fontSize: '13px', fontWeight: '600', color: '#374151', margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '200px' },
  removeBtn: { background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '16px', fontWeight: 'bold', padding: '5px' },
  primaryBtn: { width: '100%', padding: '14px', borderRadius: '12px', border: 'none', backgroundColor: '#1a1a1a', color: '#fff', fontWeight: '600', cursor: 'pointer', transition: '0.2s ease' },
  magicBtn: { width: '100%', padding: '18px', borderRadius: '14px', border: 'none', backgroundColor: '#1a1a1a', color: '#fff', fontWeight: '700', fontSize: '15px', cursor: 'pointer', transition: '0.2s' },
  statusMsg: { marginTop: '15px', fontSize: '13px', fontWeight: '600' },
  hintText: { fontSize: '11px', color: '#9ca3af', marginTop: '12px', textAlign: 'center', lineHeight: '1.4' },
  sidebarFooter: { paddingTop: '20px', borderTop: '1px solid #f3f4f6', fontSize: '11px', color: '#9ca3af', letterSpacing: '0.5px' },
  mainContent: { flex: 1, padding: '40px', overflowY: 'auto', display: 'flex', justifyContent: 'center' },
  editorContainer: { maxWidth: '850px', width: '100%' },
  paper: { backgroundColor: '#fff', borderRadius: '24px', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.05)', border: '1px solid #f3f4f6', overflow: 'hidden', display: 'flex', flexDirection: 'column', minHeight: '85vh' },
  paperHeader: { padding: '20px 32px', borderBottom: '1px solid #f3f4f6', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#ffffff' },
  badge: { padding: '6px 14px', backgroundColor: '#f3f4f6', color: '#1a1a1a', border: '1px solid #e5e7eb', borderRadius: '20px', fontSize: '11px', fontWeight: '700', textTransform: 'uppercase' },
  iconBtn: { padding: '8px', borderRadius: '8px', border: '1px solid #e5e7eb', backgroundColor: '#fff', cursor: 'pointer', color: '#1a1a1a', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  toggleBtn: { padding: '8px 18px', borderRadius: '10px', border: '1px solid #e5e7eb', backgroundColor: '#fff', cursor: 'pointer', fontSize: '13px', fontWeight: '600', color: '#374151' },
  contentArea: { padding: '50px 60px', flex: 1 },
  markdownView: { textAlign: 'left', color: '#000000' },
  textarea: { width: '100%', height: '600px', border: 'none', outline: 'none', fontSize: '16px', lineHeight: '1.8', color: '#000000', fontFamily: 'monospace', resize: 'none' },
  paperFooter: { padding: '24px 60px', backgroundColor: '#f9fafb', borderTop: '1px solid #f3f4f6', display: 'flex', alignItems: 'center', gap: '20px' },
  saveBtn: { padding: '12px 28px', borderRadius: '12px', border: 'none', backgroundColor: '#1a1a1a', color: '#fff', fontWeight: '700', cursor: 'pointer' },
  footerNote: { fontSize: '12px', color: '#9ca3af' },
  emptyState: { textAlign: 'center', marginTop: '150px' }
};

export default App;