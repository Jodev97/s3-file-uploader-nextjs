// lib/s3.ts
// AWS S3 utility functions for file uploads

import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

// Initialize S3 client
const s3Client = new S3Client({
  region: process.env.AWS_REGION || "us-east-1",
});

const bucketName = process.env.NEXT_PUBLIC_S3_BUCKET_NAME || "";

/**
 * Validates file before upload
 * - Check file size (max 5GB)
 * - Check file name length
 * - Check file type
 */
function validateFile(
  buffer: ArrayBuffer,
  fileName: string,
  fileType: string
): void {
  // Validate file size (5GB max)
  const MAX_FILE_SIZE = 5 * 1024 * 1024 * 1024; // 5GB
  if (buffer.byteLength > MAX_FILE_SIZE) {
    throw new Error("Archivo excede el límite de tamaño (máx 5GB)");
  }

  // Validate file name length
  if (fileName.length > 255) {
    throw new Error(
      "Nombre de archivo demasiado largo (máximo 255 caracteres)"
    );
  }

  // Validate file name has no dangerous characters
  const dangerousChars = /[<>:"|?*\0]/g;
  if (dangerousChars.test(fileName)) {
    throw new Error(
      "El nombre contiene caracteres no permitidos: < > : \" | ? * \\0"
    );
  }

  if (!fileType || fileType.trim().length === 0) {
    throw new Error("Tipo de archivo no especificado");
  }
}

/**
 * Generates a unique S3 key for the file
 * Format: uploads/{uuid}.{extension}
 */
function generateS3Key(fileName: string): string {
  // Generate UUID v4
  const uuid = "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });

  // Extract file extension
  const parts = fileName.split(".");
  let extension = "";

  if (parts.length > 1) {
    const ext = parts[parts.length - 1].toLowerCase();
    // Validate extension (2-5 chars, alphanumeric only)
    if (ext.length >= 2 && ext.length <= 5 && /^[a-z0-9]+$/.test(ext)) {
      extension = `.${ext}`;
    }
  }

  return `uploads/${uuid}${extension}`;
}

/**
 * Uploads a file to S3
 * Returns the S3 key of the uploaded file
 */
export async function uploadToS3(
  buffer: ArrayBuffer,
  fileName: string,
  fileType: string
): Promise<string> {
  // Validate input
  if (!bucketName) {
    throw new Error(
      "S3 bucket name not configured. Set NEXT_PUBLIC_S3_BUCKET_NAME"
    );
  }

  // Validate file
  validateFile(buffer, fileName, fileType);

  // Generate S3 key
  const s3Key = generateS3Key(fileName);

  try {
    // Create PutObjectCommand with proper configuration
    const command = new PutObjectCommand({
      Bucket: bucketName,
      Key: s3Key,
      Body: new Uint8Array(buffer),
      ContentType: fileType,
      ContentLength: buffer.byteLength,
      // Enable KMS encryption if key is configured
      ServerSideEncryption: process.env.AWS_KMS_KEY_ID ? "aws:kms" : "AES256",
      ...(process.env.AWS_KMS_KEY_ID && {
        SSEKMSKeyId: process.env.AWS_KMS_KEY_ID,
      }),
      // Add metadata for tracking
      Metadata: {
        "original-filename": Buffer.from(fileName).toString("base64"),
        "upload-date": new Date().toISOString(),
        "file-size": buffer.byteLength.toString(),
      },
    });

    // Send to S3
    await s3Client.send(command);

    console.log(`File uploaded successfully to S3: ${s3Key}`);
    return s3Key;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error("Error uploading to S3:", errorMessage);

    // Provide user-friendly error message
    if (errorMessage.includes("NoSuchBucket")) {
      throw new Error(
        `El bucket S3 '${bucketName}' no existe o no es accesible`
      );
    }
    if (errorMessage.includes("AccessDenied")) {
      throw new Error("Sin permiso para acceder al bucket S3");
    }
    if (errorMessage.includes("InvalidBucketName")) {
      throw new Error(`Nombre de bucket inválido: ${bucketName}`);
    }

    throw new Error(`Error al subir archivo a S3: ${errorMessage}`);
  }
}

/**
 * Generates a presigned URL for downloading a file from S3
 * Note: This requires the @aws-sdk/s3-request-presigner package
 */
export async function getPresignedDownloadUrl(
  s3Key: string,
  expiresIn: number = 900 // 15 minutes default
): Promise<string> {
  if (!bucketName) {
    throw new Error(
      "S3 bucket name not configured. Set NEXT_PUBLIC_S3_BUCKET_NAME"
    );
  }

  try {
    // Import dynamically to avoid bundling if not needed
    const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");
    const { GetObjectCommand } = await import("@aws-sdk/client-s3");

    const command = new GetObjectCommand({
      Bucket: bucketName,
      Key: s3Key,
    });

    const url = await getSignedUrl(s3Client, command, {
      expiresIn,
    });

    return url;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error("Error generating presigned URL:", errorMessage);
    throw new Error(`Error generando URL de descarga: ${errorMessage}`);
  }
}

/**
 * Generates a presigned URL for uploading a file to S3
 * Note: This requires the @aws-sdk/s3-request-presigner package
 */
export async function getPresignedUploadUrl(
  fileName: string,
  fileType: string,
  expiresIn: number = 900 // 15 minutes default
): Promise<{ uploadUrl: string; s3Key: string }> {
  if (!bucketName) {
    throw new Error(
      "S3 bucket name not configured. Set NEXT_PUBLIC_S3_BUCKET_NAME"
    );
  }

  // Validate file name before generating URL
  validateFile(new ArrayBuffer(0), fileName, fileType);

  try {
    // Import dynamically to avoid bundling if not needed
    const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");
    const { PutObjectCommand } = await import("@aws-sdk/client-s3");

    const s3Key = generateS3Key(fileName);

    const command = new PutObjectCommand({
      Bucket: bucketName,
      Key: s3Key,
      ContentType: fileType,
      ServerSideEncryption: process.env.AWS_KMS_KEY_ID ? "aws:kms" : "AES256",
      ...(process.env.AWS_KMS_KEY_ID && {
        SSEKMSKeyId: process.env.AWS_KMS_KEY_ID,
      }),
    });

    const uploadUrl = await getSignedUrl(s3Client, command, {
      expiresIn,
    });

    return {
      uploadUrl,
      s3Key,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error("Error generating presigned upload URL:", errorMessage);
    throw new Error(`Error generando URL de carga: ${errorMessage}`);
  }
}

/**
 * Deletes a file from S3
 */
export async function deleteFromS3(s3Key: string): Promise<void> {
  if (!bucketName) {
    throw new Error(
      "S3 bucket name not configured. Set NEXT_PUBLIC_S3_BUCKET_NAME"
    );
  }

  try {
    const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");

    const command = new DeleteObjectCommand({
      Bucket: bucketName,
      Key: s3Key,
    });

    await s3Client.send(command);
    console.log(`File deleted successfully from S3: ${s3Key}`);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error("Error deleting from S3:", errorMessage);
    throw new Error(`Error eliminando archivo de S3: ${errorMessage}`);
  }
}

/**
 * Lists all files in S3 bucket (requires ListBucket permission)
 * Returns: Array of file metadata
 */
export async function listS3Files(prefix?: string): Promise<Array<{
  key: string;
  size: number;
  modified: Date;
}>> {
  if (!bucketName) {
    throw new Error(
      "S3 bucket name not configured. Set NEXT_PUBLIC_S3_BUCKET_NAME"
    );
  }

  try {
    const { ListObjectsV2Command } = await import("@aws-sdk/client-s3");

    const command = new ListObjectsV2Command({
      Bucket: bucketName,
      Prefix: prefix || "uploads/",
      MaxKeys: 1000,
    });

    const response = await s3Client.send(command);

    if (!response.Contents) {
      return [];
    }

    return response.Contents.map((obj) => ({
      key: obj.Key || "",
      size: obj.Size || 0,
      modified: obj.LastModified || new Date(),
    }));
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error("Error listing S3 files:", errorMessage);
    throw new Error(`Error listando archivos de S3: ${errorMessage}`);
  }
}

/**
 * Gets file metadata from S3 (size, content-type, last-modified)
 */
export async function getS3FileMetadata(
  s3Key: string
): Promise<{
  key: string;
  size: number;
  contentType?: string;
  lastModified: Date;
}> {
  if (!bucketName) {
    throw new Error(
      "S3 bucket name not configured. Set NEXT_PUBLIC_S3_BUCKET_NAME"
    );
  }

  try {
    const { HeadObjectCommand } = await import("@aws-sdk/client-s3");

    const command = new HeadObjectCommand({
      Bucket: bucketName,
      Key: s3Key,
    });

    const response = await s3Client.send(command);

    return {
      key: s3Key,
      size: response.ContentLength || 0,
      contentType: response.ContentType,
      lastModified: response.LastModified || new Date(),
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error("Error getting S3 file metadata:", errorMessage);
    throw new Error(`Error obteniendo metadatos del archivo: ${errorMessage}`);
  }
}

export default {
  uploadToS3,
  getPresignedDownloadUrl,
  getPresignedUploadUrl,
  deleteFromS3,
  listS3Files,
  getS3FileMetadata,
};
