/**
 * VaultHub Documents API Service
 *
 * Provides typed methods for document management:
 * - Listing encrypted vault documents
 * - Encrypted document upload (multipart with SHA-256 + AES-256-GCM at rest)
 * - Metadata update (e.g. toggle isStarred)
 * - Deletion from vault
 * - Secure download (triggers backend decryption + SHA-256 integrity verification)
 */

import { apiClient } from './client';
import { VaultDocument, DocumentCategory, CryptoDetails } from '../types';
import { API_BASE_URL, ApiError } from './client';

export interface DocumentUploadParams {
  file: File;
  title: string;
  category: DocumentCategory;
  issuingAuthority: string;
  academicYear?: string;
  description?: string;
  isStarred?: boolean;
}

export interface DocumentUpdateParams {
  title?: string;
  isStarred?: boolean;
}

export const documentsApi = {
  /**
   * Fetch all documents owned by the current student.
   */
  async getDocuments(): Promise<VaultDocument[]> {
    return apiClient.get<VaultDocument[]>('/documents/');
  },

  /**
   * Fetch details for a specific document by ID.
   */
  async getDocument(id: string | number): Promise<VaultDocument> {
    return apiClient.get<VaultDocument>(`/documents/${id}/`);
  },

  /**
   * Upload a new academic document.
   * File will be encrypted with AES-256-GCM and hashed with SHA-256 on the backend.
   */
  async uploadDocument(params: DocumentUploadParams): Promise<VaultDocument> {
    const formData = new FormData();
    formData.append('file', params.file);
    formData.append('title', params.title);
    formData.append('category', params.category);
    formData.append('issuingAuthority', params.issuingAuthority);
    
    if (params.academicYear) {
      formData.append('academicYear', params.academicYear);
    }
    if (params.description) {
      formData.append('description', params.description);
    }
    if (params.isStarred !== undefined) {
      formData.append('isStarred', String(params.isStarred));
    }

    return apiClient.upload<VaultDocument>('/documents/', formData);
  },

  /**
   * Update document metadata (e.g. star/unstar, edit title).
   */
  async updateDocument(id: string | number, data: DocumentUpdateParams): Promise<VaultDocument> {
    return apiClient.patch<VaultDocument>(`/documents/${id}/`, data);
  },

  /**
   * Permanently delete a document from the vault and disk.
   */
  async deleteDocument(id: string | number): Promise<void> {
    await apiClient.delete(`/documents/${id}/`);
  },

  /**
   * Decrypt and download a document.
   * Prompts the browser download with the original plaintext file.
   */
  async downloadDocument(
    id: string | number, 
    fallbackFileName: string = 'document'
  ): Promise<{ blob: Blob; fileName: string; checksumSHA256?: string }> {
    return apiClient.download(`/documents/${id}/download/`, fallbackFileName);
  },

  /**
 * Retrieve a decrypted document for inline preview.
 * The server must authenticate the user, verify ownership,
 * decrypt the file, and validate its SHA-256 checksum.
 */
async previewDocument(id: string | number): Promise<Blob> {
  const response = await fetch(
    `${API_BASE_URL}/documents/${encodeURIComponent(String(id))}/download/?preview=true`,
    {
      method: 'GET',
      credentials: 'include',
      headers: {
        Accept: 'application/pdf, image/*',
      },
    }
  );

  if (!response.ok) {
    let message = `Preview failed with status ${response.status}`;

    try {
      const data = await response.json();
      if (typeof data.detail === 'string') {
        message = data.detail;
      }
    } catch {
      // Keep the fallback message if the response isn't JSON.
    }

    throw new ApiError(message, response.status);
  }

  const blob = await response.blob();

  // Reject unexpected response types rather than rendering arbitrary content.
  const type = blob.type.toLowerCase();

  if (type !== 'application/pdf' && !type.startsWith('image/')) {
    throw new Error(
      'Preview is available only for PDF and image files.'
    );
  }

  return blob;
},

  /**
   * Fetch full cryptographic metadata and raw ciphertext hex dump.
   */
  async getCryptoDetails(id: string | number): Promise<CryptoDetails> {
    return apiClient.get<CryptoDetails>(`/documents/${id}/crypto-details/`);
  },
};
