'use client';

import { useState } from 'react';
import FileUploader from './FileUploader';
import FileDownloader from './FileDownloader';

type Tab = 'upload' | 'download';

interface FileManagerIntegratedProps {
  title?: string;
  showTabs?: boolean;
}

export default function FileManagerIntegrated({
  title = 'Gestor de Archivos',
  showTabs = true,
}: FileManagerIntegratedProps) {
  const [activeTab, setActiveTab] = useState<Tab>('upload');
  const [uploadedFiles, setUploadedFiles] = useState<string[]>([]);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleFileUploaded = (fileName: string) => {
    setUploadedFiles((prev) => [fileName, ...prev]);
    setSuccessMessage(`✓ Archivo "${fileName}" cargado exitosamente`);
    setTimeout(() => setSuccessMessage(null), 5000);
  };

  const handleFileDownloaded = (fileName: string) => {
    setSuccessMessage(`✓ Descarga de "${fileName}" iniciada`);
    setTimeout(() => setSuccessMessage(null), 3000);
  };

  return (
    <div className="max-w-4xl mx-auto">
      {/* Encabezado */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">{title}</h1>
        <p className="text-gray-600 mt-2">
          Carga y descarga archivos de forma segura a través de S3
        </p>
      </div>

      {/* Mensaje de éxito */}
      {successMessage && (
        <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg animate-in fade-in">
          <p className="text-green-800 font-medium">{successMessage}</p>
        </div>
      )}

      {/* Tabs */}
      {showTabs && (
        <div className="mb-6 border-b border-gray-200">
          <div className="flex gap-8">
            <button
              onClick={() => setActiveTab('upload')}
              className={`pb-4 px-2 font-medium transition-colors border-b-2 ${
                activeTab === 'upload'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              <span className="flex items-center gap-2">
                <svg
                  className="w-5 h-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                  />
                </svg>
                Cargar Archivo
              </span>
            </button>
            <button
              onClick={() => setActiveTab('download')}
              className={`pb-4 px-2 font-medium transition-colors border-b-2 ${
                activeTab === 'download'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              <span className="flex items-center gap-2">
                <svg
                  className="w-5 h-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                  />
                </svg>
                Descargar Archivo
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Contenido */}
      <div className="bg-white rounded-lg shadow-sm p-8">
        {activeTab === 'upload' ? (
          <FileUploader onFileUploaded={handleFileUploaded} />
        ) : (
          <FileDownloader onFileDownloaded={handleFileDownloaded} />
        )}
      </div>

      {/* Archivos cargados recientemente */}
      {uploadedFiles.length > 0 && activeTab === 'upload' && (
        <div className="mt-8">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">
            Archivos Cargados Recientemente
          </h3>
          <div className="space-y-2">
            {uploadedFiles.map((file, index) => (
              <div
                key={index}
                className="flex items-center justify-between p-3 bg-blue-50 border border-blue-200 rounded-lg"
              >
                <div className="flex items-center gap-2">
                  <svg
                    className="w-5 h-5 text-blue-600"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                  >
                    <path
                      fillRule="evenodd"
                      d="M8 16.5a1 1 0 01-1-1V5.707L5.354 7.354a1 1 0 11-1.414-1.414l4-4a1 1 0 011.414 0l4 4a1 1 0 11-1.414 1.414L9 5.707V15.5a1 1 0 01-1 1z"
                      clipRule="evenodd"
                    />
                  </svg>
                  <span className="text-gray-900 font-medium">{file}</span>
                </div>
                <span className="text-sm text-green-600 font-medium">✓ Completado</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Estadísticas */}
      <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-4 border border-blue-200">
          <p className="text-blue-600 font-semibold">Almacenamiento</p>
          <p className="text-2xl font-bold text-blue-900 mt-2">AWS S3</p>
          <p className="text-sm text-blue-700 mt-1">Ilimitado con KMS</p>
        </div>
        <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-4 border border-green-200">
          <p className="text-green-600 font-semibold">Encriptación</p>
          <p className="text-2xl font-bold text-green-900 mt-2">AES-256</p>
          <p className="text-sm text-green-700 mt-1">KMS Customer-Managed</p>
        </div>
        <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg p-4 border border-purple-200">
          <p className="text-purple-600 font-semibold">Seguridad</p>
          <p className="text-2xl font-bold text-purple-900 mt-2">99.99%</p>
          <p className="text-sm text-purple-700 mt-1">URLs presignadas</p>
        </div>
      </div>
    </div>
  );
}
