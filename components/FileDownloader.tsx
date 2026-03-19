'use client';

import { useState, useEffect } from 'react';

interface FileInfo {
  s3Key: string;
  fileName: string;
  size: number;
  date: string;
}

interface FileDownloaderProps {
  onFileDownloaded?: (fileName: string) => void;
}

export default function FileDownloader({ onFileDownloaded }: FileDownloaderProps) {
  const [files, setFiles] = useState<FileInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [s3Key, setS3Key] = useState('');

  // Descargar un archivo usando su S3 key
  const downloadFile = async (s3Key: string, fileName: string) => {
    try {
      setDownloading(s3Key);
      setError(null);

      // Obtener la presigned URL
      const response = await fetch(
        `/api/files/download?s3Key=${encodeURIComponent(s3Key)}&ttl=900`
      );

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Error al obtener URL de descarga');
      }

      const { data } = await response.json();
      const { downloadUrl } = data;

      // Crear enlace temporal y descargar
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      // Callback
      if (onFileDownloaded) {
        onFileDownloaded(fileName);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error desconocido');
    } finally {
      setDownloading(null);
    }
  };

  // Generar URL presignada para compartir
  const generateShareLink = async (s3Key: string) => {
    try {
      setError(null);

      const response = await fetch(
        `/api/files/download?s3Key=${encodeURIComponent(s3Key)}&ttl=3600`
      );

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Error al generar enlace');
      }

      const { data } = await response.json();
      const { downloadUrl } = data;

      // Copiar a clipboard
      await navigator.clipboard.writeText(downloadUrl);
      alert('Enlace copiado al portapapeles');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error desconocido');
    }
  };

  // Descargar archivo por S3 key manual
  const handleManualDownload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!s3Key.trim()) return;

    const fileName = s3Key.split('/').pop() || 'archivo';
    await downloadFile(s3Key, fileName);
    setS3Key('');
  };

  // Formatear tamaño de archivo
  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
  };

  return (
    <div className="space-y-6">
      {/* Formulario para descargar por S3 Key */}
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          Descargar por S3 Key
        </h3>
        <form onSubmit={handleManualDownload} className="flex gap-2">
          <input
            type="text"
            value={s3Key}
            onChange={(e) => setS3Key(e.target.value)}
            placeholder="Ej: uploads/550e8400-e29b-41d4-a716-446655440000.pdf"
            className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            type="submit"
            disabled={!s3Key.trim() || downloading !== null}
            className="px-6 py-2 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
          >
            {downloading === s3Key ? 'Descargando...' : 'Descargar'}
          </button>
        </form>
        <p className="text-sm text-gray-500 mt-2">
          Ingresa la clave S3 del archivo que deseas descargar (ej: uploads/nombre.pdf)
        </p>
      </div>

      {/* Lista de archivos recientes (simulada) */}
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          Descargas Recientes
        </h3>

        {files.length === 0 ? (
          <div className="text-center py-8">
            <svg
              className="mx-auto h-12 w-12 text-gray-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M12 8v4m0 4v.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <p className="text-gray-500 mt-2">
              No hay archivos descargables en este momento
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {files.map((file) => (
              <div
                key={file.s3Key}
                className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
              >
                <div className="flex-1">
                  <p className="font-medium text-gray-900">{file.fileName}</p>
                  <p className="text-sm text-gray-500">
                    {formatFileSize(file.size)} • {file.date}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => downloadFile(file.s3Key, file.fileName)}
                    disabled={downloading !== null}
                    className="px-4 py-1 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
                  >
                    {downloading === file.s3Key ? 'Descargando...' : 'Descargar'}
                  </button>
                  <button
                    onClick={() => generateShareLink(file.s3Key)}
                    disabled={downloading !== null}
                    title="Copiar enlace compartible"
                    className="px-4 py-1 bg-gray-600 text-white text-sm rounded-lg hover:bg-gray-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
                  >
                    Compartir
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Mensajes de error */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-red-800 font-medium">Error al descargar</p>
          <p className="text-red-600 text-sm mt-1">{error}</p>
        </div>
      )}

      {/* Información útil */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <p className="text-sm text-blue-900">
          <strong>💡 Tip:</strong> Los enlaces de descarga son seguros y expiran
          después de 15 minutos. Puedes generar un enlace compartible de 1 hora
          haciendo clic en "Compartir".
        </p>
      </div>
    </div>
  );
}
