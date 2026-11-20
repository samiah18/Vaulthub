
import React from 'react';

import {
  FileSpreadsheet,
  Award,
  FileText,
  CreditCard,
  CheckCircle2,
  Star,
  Download,
  Lock,
  Trash2,
  Building2,
  Binary,
  Image as ImageIcon,
  File,
} from 'lucide-react';

import { VaultDocument, DocumentCategory } from '../types';
import { formatBytes, formatDate } from '../utils/formatters';

interface DocumentCardProps {
  document: VaultDocument;
  onView: (doc: VaultDocument) => void;
  onDownload: (doc: VaultDocument) => void;
  onDelete: (doc: VaultDocument) => void;
  onToggleStar: (docId: string) => void;
  onInspectCrypto?: (doc: VaultDocument) => void;
}

export const DocumentCard: React.FC<DocumentCardProps> = ({
  document: doc,
  onView,
  onDownload,
  onDelete,
  onToggleStar,
  onInspectCrypto,
}) => {
  const getCategoryTheme = (category: DocumentCategory) => {
    switch (category) {
      case 'Transcripts':
        return {
          icon: <FileSpreadsheet className="w-4 h-4 text-indigo-600" />,
          accent: 'border-indigo-100 hover:border-indigo-300',
          previewBg: 'bg-indigo-50/50',
        };

      case 'Certificates':
        return {
          icon: <Award className="w-4 h-4 text-sky-600" />,
          accent: 'border-sky-100 hover:border-sky-300',
          previewBg: 'bg-sky-50/50',
        };

      case 'Resumes':
        return {
          icon: <FileText className="w-4 h-4 text-amber-600" />,
          accent: 'border-amber-100 hover:border-amber-300',
          previewBg: 'bg-amber-50/50',
        };

      case 'Identification Cards':
        return {
          icon: <CreditCard className="w-4 h-4 text-emerald-600" />,
          accent: 'border-emerald-100 hover:border-emerald-300',
          previewBg: 'bg-emerald-50/50',
        };

      case 'Clearances':
        return {
          icon: <CheckCircle2 className="w-4 h-4 text-purple-600" />,
          accent: 'border-purple-100 hover:border-purple-300',
          previewBg: 'bg-purple-50/50',
        };
    }
  };

  const theme = getCategoryTheme(doc.category);

  // Render a neutral thumbnail without displaying fictional document details.
  const renderVisualPreview = () => {
    const fileName = doc.fileName.toLowerCase();

    const isImage = /\.(png|jpe?g|webp|gif|bmp)$/i.test(fileName);
    const isPdf = /\.pdf$/i.test(fileName);

    let Icon = File;

    if (isImage) {
      Icon = ImageIcon;
    } else if (doc.category === 'Transcripts') {
      Icon = FileSpreadsheet;
    } else if (doc.category === 'Certificates') {
      Icon = Award;
    } else if (doc.category === 'Identification Cards') {
      Icon = CreditCard;
    } else if (doc.category === 'Clearances') {
      Icon = CheckCircle2;
    } else if (doc.category === 'Resumes') {
      Icon = FileText;
    } else if (isPdf) {
      Icon = FileText;
    }

    return (
      <div
        className={`h-32 w-full ${theme?.previewBg ?? 'bg-slate-50'} border-b border-slate-200 flex flex-col items-center justify-center gap-2`}
        aria-label={`File thumbnail for ${doc.fileName}`}
      >
        <div className="w-14 h-14 rounded-2xl bg-white border border-slate-200 flex items-center justify-center shadow-sm">
          <Icon className="w-7 h-7 text-slate-500" />
        </div>

        <span className="text-xs font-semibold text-slate-600">
          {isImage
            ? 'Image file'
            : isPdf
              ? 'PDF document'
              : 'Uploaded document'}
        </span>

        <span
          className="text-[10px] text-slate-400 max-w-[90%] truncate px-2"
          title={doc.fileName}
        >
          {doc.fileName}
        </span>
      </div>
    );
  };

  return (
    <div
      className={`bg-white border rounded-xl overflow-hidden shadow-xs hover:shadow-md transition-all duration-200 flex flex-col justify-between group ${theme?.accent ?? 'border-slate-200 hover:border-slate-300'}`}
    >
      {/* Top Visual Area with Overlay Action Buttons */}
      <div className="relative">
        {renderVisualPreview()}

        {/* Star Action */}
        <div className="absolute top-2 right-2 flex items-center gap-1 z-10">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleStar(doc.id);
            }}
            title={
              doc.isStarred
                ? 'Remove from Starred & Important'
                : 'Mark as Starred & Important'
            }
            aria-label={
              doc.isStarred
                ? 'Remove from Starred & Important'
                : 'Mark as Starred & Important'
            }
            className={`p-1.5 rounded-full backdrop-blur-xs shadow-xs transition-all cursor-pointer ${
              doc.isStarred
                ? 'bg-amber-50 text-amber-500 border border-amber-200 hover:bg-amber-100'
                : 'bg-white/95 text-slate-400 hover:text-amber-500 border border-slate-200/80 hover:bg-white'
            }`}
          >
            <Star
              className={`w-3.5 h-3.5 ${
                doc.isStarred ? 'text-amber-500 fill-amber-500' : ''
              }`}
            />
          </button>
        </div>

        {/* Security Tag */}
        <div className="absolute bottom-2 left-2 flex items-center gap-1 bg-white/95 backdrop-blur-xs text-slate-700 text-[10px] px-2 py-0.5 rounded-full shadow-xs border border-slate-200 font-medium">
          <Lock className="w-2.5 h-2.5 text-emerald-600" />
          <span>Encrypted</span>
        </div>
      </div>

      {/* Card Content */}
      <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
        <div>
          {/* Category and Date */}
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span className="font-medium text-slate-600">
              {doc.category}
            </span>
            <span>{formatDate(doc.uploadDate)}</span>
          </div>

          {/* Document Title */}
          <h3
            onClick={() => onView(doc)}
            className="mt-1 font-semibold text-slate-900 text-sm line-clamp-1 hover:text-indigo-600 cursor-pointer transition-colors"
            title={doc.title}
          >
            {doc.title}
          </h3>

          {/* Issuing Authority */}
          <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500 truncate">
            <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
            <span className="truncate">{doc.issuingAuthority}</span>
          </div>
        </div>

        {/* Footer: File Size and Actions */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
          <span className="text-[11px] font-mono text-slate-400 tabular-nums">
            {formatBytes(doc.fileSizeBytes)}
          </span>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onView(doc)}
              className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:text-indigo-600 hover:bg-slate-100 rounded-md transition-colors"
            >
              Open
            </button>

            {onInspectCrypto && (
              <button
                type="button"
                onClick={() => onInspectCrypto(doc)}
                title="Inspect AES-256 Ciphertext & Cryptography"
                aria-label="Inspect document encryption"
                className="p-1 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded-md transition-colors cursor-pointer"
              >
                <Binary className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => onDownload(doc)}
              title="Download file"
              aria-label="Download document"
              className="p-1 text-slate-400 hover:text-indigo-600 hover:bg-slate-100 rounded-md transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => onDelete(doc)}
              title="Delete document"
              aria-label="Delete document"
              className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
