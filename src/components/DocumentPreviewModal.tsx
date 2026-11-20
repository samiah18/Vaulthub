import React, { useEffect, useState } from 'react';
import { 
  X, 
  Download, 
  ShieldCheck, 
  FileText, 
  CheckCircle2, 
  Copy, 
  Check, 
  Award, 
  FileSpreadsheet, 
  CreditCard, 
  Building2, 
  Calendar, 
  Lock, 
  Share2, 
  HardDrive, 
  Star,
  Binary
} from 'lucide-react';
import { VaultDocument } from '../types';
import { formatBytes, formatDate, truncateHash } from '../utils/formatters';
import { documentsApi } from '../api/documents';

interface DocumentPreviewModalProps {
  document: VaultDocument | null;
  isOpen: boolean;
  onClose: () => void;
  onDownload: (doc: VaultDocument) => void;
  onToggleStar: (docId: string) => void;
  onInspectCrypto?: (doc: VaultDocument) => void;
}

export const DocumentPreviewModal: React.FC<DocumentPreviewModalProps> = ({
  document: doc,
  isOpen,
  onClose,
  onDownload,
  onToggleStar,
  onInspectCrypto,
}) => {
  const [copiedHash, setCopiedHash] = useState(false);
  const [showSecurityDetails, setShowSecurityDetails] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
const [previewType, setPreviewType] = useState('');
const [previewLoading, setPreviewLoading] = useState(false);
const [previewError, setPreviewError] = useState<string | null>(null);

useEffect(() => {
  if (!isOpen || !doc) {
    setPreviewUrl(null);
    setPreviewType('');
    setPreviewLoading(false);
    setPreviewError(null);
    return;
  }

  let objectUrl: string | null = null;
  let cancelled = false;

  const loadPreview = async () => {
    setPreviewLoading(true);
    setPreviewError(null);
    setPreviewUrl(null);
    setPreviewType('');

    try {
      const blob = await documentsApi.previewDocument(doc.id);

      if (cancelled) return;

      const type = blob.type.split(';')[0].trim().toLowerCase();
      const allowedTypes = [
        'application/pdf',
        'image/png',
        'image/jpeg',
        'image/webp',
        'image/gif',
      ];

      if (!allowedTypes.includes(type)) {
        throw new Error(
          'Preview is unavailable for this file type. Please download the document instead.'
        );
      }

      objectUrl = URL.createObjectURL(blob);
      setPreviewType(type);
      setPreviewUrl(objectUrl);
    } catch (error) {
      if (!cancelled) {
        setPreviewError(
          error instanceof Error
            ? error.message
            : 'Unable to load the document preview.'
        );
      }
    } finally {
      if (!cancelled) {
        setPreviewLoading(false);
      }
    }
  };

  void loadPreview();

  return () => {
    cancelled = true;

    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  };
}, [isOpen, doc?.id]);

  if (!isOpen || !doc) return null;

  const handleCopyHash = () => {
    navigator.clipboard.writeText(doc.checksumSHA256);
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl max-w-4xl w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Top Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
              {doc.category === 'Transcripts' && <FileSpreadsheet className="w-5 h-5" />}
              {doc.category === 'Certificates' && <Award className="w-5 h-5" />}
              {doc.category === 'Resumes' && <FileText className="w-5 h-5" />}
              {doc.category === 'Identification Cards' && <CreditCard className="w-5 h-5" />}
              {doc.category === 'Clearances' && <CheckCircle2 className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 truncate">
                {doc.title}
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5">
                <span>{doc.category}</span>
                <span>·</span>
                <span className="font-mono">{formatBytes(doc.fileSizeBytes)}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                  <Lock className="w-3 h-3 text-emerald-600" />
                  <span>Encrypted</span>
                </span>
                {doc.isStarred && (
                  <>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 text-amber-700 bg-amber-50 border border-amber-200/80 px-1.5 py-0.5 rounded text-[11px] font-semibold">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                      <span>Important</span>
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Mark as Starred & Important Button */}
            <button
              type="button"
              onClick={() => onToggleStar(doc.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                doc.isStarred
                  ? 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100 shadow-2xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 shadow-2xs'
              }`}
              title={doc.isStarred ? 'Remove from Starred & Important' : 'Mark as Starred & Important'}
            >
              <Star className={`w-3.5 h-3.5 transition-colors ${doc.isStarred ? 'fill-amber-400 text-amber-500' : 'text-slate-400'}`} />
              <span className="hidden sm:inline">{doc.isStarred ? 'Starred & Important' : 'Star & Important'}</span>
            </button>

            <button
              onClick={() => onDownload(doc)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors shadow-xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 p-2 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Document Area */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50/70 space-y-6">
          
          {/* Actual Uploaded Document Preview */}
<div className="max-w-4xl mx-auto">
  <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden min-h-[360px] flex items-center justify-center">
    {previewLoading ? (
      <div className="p-10 text-center">
        <div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin mx-auto" />
        <p className="mt-4 text-sm text-slate-600">
          Loading your document securely...
        </p>
      </div>
    ) : previewError ? (
      <div className="p-10 text-center max-w-md">
        <FileText className="w-12 h-12 text-slate-400 mx-auto" />

        <h3 className="mt-4 font-semibold text-slate-800">
          Preview unavailable
        </h3>

        <p className="mt-2 text-sm text-slate-500 break-words">
          {previewError}
        </p>

        <button
          type="button"
          onClick={() => onDownload(doc)}
          className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
        >
          <Download className="w-4 h-4" />
          Download document
        </button>
      </div>
    ) : previewUrl && previewType === 'application/pdf' ? (
      <iframe
        key={previewUrl}
        src={previewUrl}
        title={`Preview of ${doc.fileName}`}
        className="w-full h-[65vh] min-h-[500px] border-0"
      />
    ) : previewUrl && previewType.startsWith('image/') ? (
      <div className="p-4 sm:p-8 w-full flex items-center justify-center">
        <img
          src={previewUrl}
          alt={`Preview of ${doc.fileName}`}
          className="max-w-full max-h-[65vh] object-contain rounded-lg"
        />
      </div>
    ) : (
      <div className="p-10 text-center">
        <FileText className="w-12 h-12 text-slate-400 mx-auto" />
        <p className="mt-4 text-sm text-slate-600">
          Select a supported PDF or image document to preview it.
        </p>
      </div>
    )}
  </div>
</div>

          {/* Document Properties Card */}
          <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
            <h4 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
              Document Properties & Metadata
            </h4>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <span className="text-slate-400 text-[11px] block">Issuing Authority</span>
                <span className="font-semibold text-slate-800 mt-0.5 block truncate">{doc.issuingAuthority}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[11px] block">Academic Period</span>
                <span className="font-semibold text-slate-800 mt-0.5 block">{doc.academicYear || 'General Archive'}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[11px] block">File Size</span>
                <span className="font-mono text-slate-800 mt-0.5 block tabular-nums">{formatBytes(doc.fileSizeBytes)}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[11px] block">Upload Date</span>
                <span className="font-mono text-slate-800 mt-0.5 block">{formatDate(doc.uploadDate)}</span>
              </div>
            </div>

            {/* Collapsible Security Info */}
            <div className="pt-3 border-t border-slate-100">
              <button
                onClick={() => setShowSecurityDetails(!showSecurityDetails)}
                className="text-xs font-medium text-slate-600 hover:text-indigo-600 flex items-center gap-1.5 transition-colors"
              >
                <Lock className="w-3.5 h-3.5 text-emerald-600" />
                <span>{showSecurityDetails ? 'Hide Security & Verification Details' : 'View Security & Verification Details'}</span>
              </button>

              {showSecurityDetails && (
                <div className="mt-3 p-3 bg-slate-50 border border-slate-200/80 rounded-lg space-y-2 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Encryption Standard:</span>
                    <span className="font-mono text-slate-800 font-medium">AES-256-GCM (Protected at rest)</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Integrity Checksum:</span>
                    <div className="flex items-center gap-1.5 font-mono text-slate-700">
                      <span>{truncateHash(doc.checksumSHA256, 12, 8)}</span>
                      <button
                        onClick={handleCopyHash}
                        className="text-indigo-600 hover:text-indigo-800 p-0.5"
                        title="Copy SHA-256"
                      >
                        {copiedHash ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      </button>
                    </div>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Access Permission:</span>
                    <span className="text-emerald-700 font-semibold">Private to authenticated student</span>
                  </div>

                  {onInspectCrypto && (
                    <div className="pt-2 border-t border-slate-200">
                      <button
                        type="button"
                        onClick={() => {
                          onInspectCrypto(doc);
                        }}
                        className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-2xs"
                      >
                        <Binary className="w-3.5 h-3.5" />
                        <span>Launch Cryptographic Hex & Integrity Inspector</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

          </div>

        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-white flex items-center justify-between shrink-0 text-xs">
          <span className="text-slate-400 font-mono text-[11px]">
            {doc.fileName}
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
};
