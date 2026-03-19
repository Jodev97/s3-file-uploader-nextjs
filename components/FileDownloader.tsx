'use client';

import { useState, useEffect } from 'react';

interface FileInfo {
  key: string;
  fileName: string;
  size: number;
  modified: string;
}

interface FileDownloaderProps {
  onFileDownloaded?: (fileName: string) => void;
}

export default function FileDownloader({ onFileDownloaded }: FileDownloaderProps) {
  const [files, setFiles] = useState<FileInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [s3Key, setS3Key] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  // Fetch files from S3 on component mount
  useEffect(() => {
    const fetchFiles = async () => {
      try {
        setLoading(true);
        setError(null);
        const response = await fetch('/api/files/list');

        if (!response.ok) {
          const data = await response.json();
          throw new Error(data.message || 'Error al cargar la lista de archivos');
        }

        const { data } = await response.json();
        setFiles(data.files);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error desconocido');
      } finally {
        setLoading(false);
      }
    };

    fetchFiles();
  }, []);

  // Filter files based on search term
  const filteredFiles = files.filter((file: FileInfo) =>
    file.fileName.toLowerCase().includes(searchTerm.toLowerCase())
  );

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

      {/* Explorador de archivos */}
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-gray-900">
            Explorador de Archivos
          </h3>
          {loading && (
            <span className="text-sm text-gray-500">Cargando...</span>
          )}
        </div>

        {/* Search box */}
        <div className="mb-4">
          <input
            type="text"
            placeholder="Buscar archivos..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {loading ? (
          <div className="text-center py-8">
            <div className="inline-block animate-spin">
              <svg
                className="w-8 h-8 text-blue-600"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
            </div>
            <p className="text-gray-500 mt-2">Cargando archivos...</p>
          </div>
        ) : filteredFiles.length === 0 ? (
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
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
            <p className="text-gray-500 mt-2">
              {searchTerm ? 'No se encontraron archivos' : 'No hay archivos disponibles'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-gray-200 bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">Nombre</th>
                  <th className="px-4 py-3 text-right text-sm font-semibold text-gray-700">Tamaño</th>
                  <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">Modificado</th>
                  <th className="px-4 py-3 text-right text-sm font-semibold text-gray-700">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredFiles.map((file: FileInfo) => (
                  <tr
                    key={file.key}
                    className="border-b border-gray-200 hover:bg-gray-50 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <svg
                          className="w-4 h-4 text-gray-400"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path
                            fillRule="evenodd"
                            d="M8 16.5a1 1 0 01-1-1V5.707L5.354 7.354a1 1 0 11-1.414-1.414l4-4a1 1 0 011.414 0l4 4a1 1 0 11-1.414 1.414L9 5.707V15.5a1 1 0 01-1 1z"
                            clipRule="evenodd"
                          />
                        </svg>
                        <span className="font-medium text-gray-900 truncate">
                          {file.fileName}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right text-sm text-gray-600">
                      {formatFileSize(file.size)}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">
                      {new Date(file.modified).toLocaleDateString('es-ES', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex gap-2 justify-end">
                        <button
                          onClick={() => downloadFile(file.key, file.fileName)}
                          disabled={downloading !== null}
                          className="px-3 py-1 bg-blue-600 text-white text-xs rounded hover:bg-blue-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
                        >
                          {downloading === file.key ? '...' : '↓'}
                        </button>
                        <button
                          onClick={() => generateShareLink(file.key)}
                          disabled={downloading !== null}
                          title="Copiar enlace compartible"
                          className="px-3 py-1 bg-gray-600 text-white text-xs rounded hover:bg-gray-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
                        >
                          📋
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Info footer */}
        {!loading && filteredFiles.length > 0 && (
          <p className="text-sm text-gray-500 mt-4 text-right">
            Mostrando {filteredFiles.length} de {files.length} archivos
          </p>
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
