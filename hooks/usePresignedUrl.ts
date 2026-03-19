// hooks/usePresignedUrl.ts
// Hook React para generar presigned URLs y subir/descargar archivos

import { useState, useCallback } from "react";

interface PresignedUrlResponse {
  uploadUrl?: string;
  downloadUrl?: string;
  s3Key: string;
  expires: number;
  expiresIn: number;
  metadata: {
    fileName: string;
    fileSize: number;
    fileType: string;
  };
}

interface UsePresignedUrlOptions {
  workspaceId: number;
  onSuccess?: (s3Key: string) => void;
  onError?: (error: Error) => void;
}

export function usePresignedUrl(options: UsePresignedUrlOptions) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);

  /**
   * Genera una presigned URL para upload
   */
  const generateUploadUrl = useCallback(
    async (file: File): Promise<PresignedUrlResponse | null> => {
      try {
        setLoading(true);
        setError(null);

        // 1. Obtener presigned URL del backend
        const response = await fetch("/api/files/upload", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            fileName: file.name,
            fileSize: file.size,
            fileType: file.type,
            workspaceId: options.workspaceId,
          }),
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.error || "Failed to generate upload URL");
        }

        const { data } = await response.json();

        // 2. Subir archivo a S3 usando la presigned URL
        const uploadResponse = await fetch(data.uploadUrl, {
          method: "PUT",
          headers: {
            "Content-Type": file.type,
          },
          body: file,
        });

        if (!uploadResponse.ok) {
          throw new Error("Failed to upload file to S3");
        }

        // 3. Callback de éxito
        if (options.onSuccess) {
          options.onSuccess(data.s3Key);
        }

        setLoading(false);
        return data;
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        setError(error);

        if (options.onError) {
          options.onError(error);
        }

        setLoading(false);
        return null;
      }
    },
    [options],
  );

  /**
   * Genera una presigned URL para download
   */
  const generateDownloadUrl = useCallback(
    async (s3Key: string): Promise<string | null> => {
      try {
        setLoading(true);
        setError(null);

        const response = await fetch(
          `/api/files/download?s3Key=${encodeURIComponent(s3Key)}&workspaceId=${options.workspaceId}`,
          {
            method: "GET",
          },
        );

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.error || "Failed to generate download URL");
        }

        const { data } = await response.json();

        setLoading(false);
        return data.downloadUrl;
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        setError(error);

        if (options.onError) {
          options.onError(error);
        }

        setLoading(false);
        return null;
      }
    },
    [options],
  );

  /**
   * Descarga un archivo desde S3
   */
  const downloadFile = useCallback(
    async (s3Key: string, fileName: string) => {
      try {
        const downloadUrl = await generateDownloadUrl(s3Key);
        if (!downloadUrl) return;

        // Crear elemento <a> para descargar
        const link = document.createElement("a");
        link.href = downloadUrl;
        link.download = fileName;
        link.click();
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        setError(error);

        if (options.onError) {
          options.onError(error);
        }
      }
    },
    [generateDownloadUrl, options],
  );

  /**
   * Sube un archivo
   */
  const uploadFile = useCallback(
    async (file: File): Promise<string | null> => {
      try {
        const result = await generateUploadUrl(file);
        return result?.s3Key || null;
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        setError(error);
        if (options.onError) {
          options.onError(error);
        }
        return null;
      }
    },
    [generateUploadUrl, options],
  );

  return {
    loading,
    error,
    uploadProgress,
    generateUploadUrl,
    generateDownloadUrl,
    uploadFile,
    downloadFile,
  };
}

export default usePresignedUrl;
