import React, { useEffect, useState } from 'react';
import { apiBlobRequest } from '../api';

const DOCUMENT_LABELS = {
  claim_form: 'Claim form',
  fir: 'FIR',
  rc: 'RC',
  repair_estimate: 'Repair estimate',
  invoice: 'Invoice',
  photo: 'Damage photo',
};

function formatDate(value) {
  return value ? new Date(value).toLocaleString() : '—';
}

export default function ClaimFiles({ claimId, documents, token }) {
  const [files, setFiles] = useState(() => documents.map(document => ({
    ...document, state: 'loading', url: null, error: '',
  })));
  const [viewer, setViewer] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const blobUrls = [];
    const entries = documents.map(document => ({ ...document, state: 'loading', url: null, error: '' }));
    setFiles(entries);
    setViewer(null);

    async function load(document) {
      try {
        const blob = await apiBlobRequest(
          `/api/claims/${claimId}/documents/${document.document_id}/file`, token,
        );
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        blobUrls.push(url);
        setFiles(current => current.map(item => item.document_id === document.document_id
          ? { ...item, state: 'ready', url }
          : item));
      } catch (error) {
        if (!cancelled) {
          setFiles(current => current.map(item => item.document_id === document.document_id
            ? { ...item, state: 'error', error: error.message || 'Unable to load this file.' }
            : item));
        }
      }
    }

    documents.forEach(load);
    return () => {
      cancelled = true;
      blobUrls.forEach(URL.revokeObjectURL);
    };
  }, [claimId, documents, token]);

  useEffect(() => {
    if (!viewer) return undefined;
    const onKeyDown = event => { if (event.key === 'Escape') setViewer(null); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewer]);

  return <>
    {!files.length ? <p className="text-muted">No uploaded documents or photos.</p> : (
      <div className="claim-files-list">
        {files.map(file => {
          const contentType = (file.content_type || '').toLowerCase();
          const isImage = contentType.startsWith('image/');
          const isPdf = contentType === 'application/pdf' || file.original_filename?.toLowerCase().endsWith('.pdf');
          return <article className="claim-file" key={file.document_id}>
            <div className="claim-file-meta">
              <strong>{DOCUMENT_LABELS[file.doc_type] || file.doc_type}</strong>
              <span>{file.original_filename || 'Uploaded file'}</span>
              <small>Uploaded {formatDate(file.uploaded_at)}</small>
            </div>
            {file.state === 'loading' && <span className="text-muted">Loading file…</span>}
            {file.state === 'error' && <div className="alert alert-error claim-file-error" role="alert">Could not load file: {file.error}</div>}
            {file.state === 'ready' && isImage && <button type="button" className="file-thumbnail-button" onClick={() => setViewer(file)} aria-label={`Enlarge ${file.original_filename}`}>
              <img className="file-thumbnail" src={file.url} alt={file.original_filename || 'Uploaded claim image'} />
              <span>Click to enlarge</span>
            </button>}
            {file.state === 'ready' && isPdf && <a className="btn btn-outline file-open-link" href={file.url} target="_blank" rel="noopener noreferrer">Open PDF</a>}
            {file.state === 'ready' && !isImage && !isPdf && <a className="btn btn-outline file-open-link" href={file.url} download={file.original_filename || 'claim-document'}>Download file</a>}
          </article>;
        })}
      </div>
    )}
    {viewer && <div className="image-viewer-backdrop" role="dialog" aria-modal="true" aria-label="Image viewer" onClick={() => setViewer(null)}>
      <div className="image-viewer-panel" onClick={event => event.stopPropagation()}>
        <button type="button" className="image-viewer-close" onClick={() => setViewer(null)}>Close</button>
        <img src={viewer.url} alt={viewer.original_filename || 'Uploaded claim image'} />
        <div>{viewer.original_filename}</div>
      </div>
    </div>}
  </>;
}
