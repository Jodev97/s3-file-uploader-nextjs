// components/FileManager.tsx
// Componentes ejemplo para upload y download de archivos

import React, { useState, useCallback } from "react";
import { usePresignedUrl } from "@/hooks/usePresignedUrl";

/**
 * Componente de Upload de archivo
 */
export const FileUploadWidget = ({
  workspaceId,
  onFileUploaded,
}: {
  workspaceId: number;
  onFileUploaded?: (s3Key: string, fileName: string) => void;
}) => {
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const { loading, error, uploadFile } = usePresignedUrl({
    workspaceId,
    onSuccess: (s3Key) => {
      console.log("✓ Archivo subido:", s3Key);
      if (onFileUploaded) {
        onFileUploaded(s3Key, selectedFile?.name || "");
      }
      setSelectedFile(null);
    },
    onError: (error) => {
      console.error("✗ Error:", error.message);
    },
  });

  const handleUpload = useCallback(async () => {
    if (!selectedFile) return;

    const s3Key = await uploadFile(selectedFile);
    if (s3Key) {
      // s3Key ya fue manejado en onSuccess
      console.log("Archivo disponible en S3:", s3Key);
    }
  }, [selectedFile, uploadFile]);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    const files = e.dataTransfer.files;
    if (files && files[0]) {
      setSelectedFile(files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto">
      {/* Drag and Drop Area */}
      <div
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        className={`
          border-2 border-dashed rounded-lg p-8 text-center transition
          ${
            dragActive
              ? "border-blue-500 bg-blue-50"
              : "border-gray-300 bg-gray-50"
          }
          ${selectedFile ? "border-green-500 bg-green-50" : ""}
        `}
      >
        <svg
          className="w-12 h-12 mx-auto mb-4 text-gray-400"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
          />
        </svg>

        <p className="mb-2 text-sm text-gray-600">
          <span className="font-semibold">Haz click para seleccionar</span> o
          arrastra un archivo aquí
        </p>

        <input
          type="file"
          onChange={handleFileChange}
          className="hidden"
          id="file-input"
          disabled={loading}
        />

        <label
          htmlFor="file-input"
          className="inline-block px-4 py-2 bg-blue-500 text-white rounded-lg cursor-pointer hover:bg-blue-600 disabled:opacity-50"
        >
          Seleccionar archivo
        </label>
      </div>

      {/* Selected File Info */}
      {selectedFile && (
        <div className="mt-4 p-4 bg-white border border-gray-200 rounded-lg">
          <div className="flex items-center justify-between mb-2">
            <div>
              <p className="text-sm font-medium text-gray-900">
                {selectedFile.name}
              </p>
              <p className="text-xs text-gray-500">
                {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
              </p>
            </div>
            <button
              onClick={() => setSelectedFile(null)}
              className="text-gray-400 hover:text-gray-600"
            >
              ✕
            </button>
          </div>

          <button
            onClick={handleUpload}
            disabled={loading}
            className="w-full px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? "Subiendo..." : "Subir archivo"}
          </button>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-sm font-medium text-red-800">{error.message}</p>
        </div>
      )}
    </div>
  );
};

/**
 * Componente para mostrar un archivo y descargarlo
 */
export const FileDownloadWidget = ({
  fileName,
  s3Key,
  workspaceId,
}: {
  fileName: string;
  s3Key: string;
  workspaceId: number;
}) => {
  const { loading, error, downloadFile } = usePresignedUrl({
    workspaceId,
  });

  const handleDownload = async () => {
    await downloadFile(s3Key, fileName);
  };

  return (
    <div className="w-full max-w-md mx-auto">
      <div className="p-4 bg-white border border-gray-200 rounded-lg">
        <div className="flex items-center gap-4">
          {/* File Icon */}
          <div className="flex-shrink-0">
            <svg
              className="w-8 h-8 text-gray-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
          </div>

          {/* File Info */}
          <div className="flex-1">
            <p className="text-sm font-medium text-gray-900">{fileName}</p>
            <p className="text-xs text-gray-500">{s3Key}</p>
          </div>

          {/* Download Button */}
          <button
            onClick={handleDownload}
            disabled={loading}
            className="flex-shrink-0 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium"
          >
            {loading ? "..." : "↓"}
          </button>
        </div>

        {error && (
          <p className="mt-2 text-xs text-red-600">{error.message}</p>
        )}
      </div>
    </div>
  );
};

/**
 * Componente completo: Lista de archivos
 */
export const FileManager = ({
  workspaceId,
  files = [],
}: {
  workspaceId: number;
  files?: Array<{ id: string; fileName: string; s3Key: string }>;
}) => {
  const [uploadedFiles, setUploadedFiles] = useState(files);

  const handleFileUploaded = (s3Key: string, fileName: string) => {
    setUploadedFiles((prev) => [
      ...prev,
      {
        id: Math.random().toString(),
        fileName,
        s3Key,
      },
    ]);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold mb-4">Subir archivo</h2>
        <FileUploadWidget
          workspaceId={workspaceId}
          onFileUploaded={handleFileUploaded}
        />
      </div>

      {uploadedFiles.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold mb-4">Mis archivos</h2>
          <div className="space-y-2">
            {uploadedFiles.map((file) => (
              <FileDownloadWidget
                key={file.id}
                fileName={file.fileName}
                s3Key={file.s3Key}
                workspaceId={workspaceId}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default FileManager;
