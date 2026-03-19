// app/api/files/download/route.ts
// API endpoint para generar presigned URLs de descarga

import { NextRequest, NextResponse } from "next/server";
import { getPresignedDownloadUrl } from "@/lib/s3";

/**
 * GET /api/files/download?s3Key=...
 * Genera una presigned URL para descargar un archivo desde S3
 *
 * Query Parameters:
 * - s3Key (required): La clave S3 del archivo a descargar
 * - ttl (optional): Tiempo de expiración en segundos (default: 900 = 15 min)
 *
 * Response:
 * {
 *   "success": true,
 *   "data": {
 *     "downloadUrl": "https://bucket.s3.region.amazonaws.com/...",
 *     "s3Key": "uploads/file-uuid.pdf",
 *     "expires": 1234567890000,
 *     "expiresIn": 900
 *   }
 * }
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const s3Key = searchParams.get("s3Key");
    const ttlParam = searchParams.get("ttl");

    // Validar parámetros requeridos
    if (!s3Key) {
      return NextResponse.json(
        {
          error: "MISSING_REQUIRED_PARAM",
          message: "Parámetro requerido faltante: s3Key",
        },
        { status: 400 }
      );
    }

    // Validar que s3Key no sea una ruta relativa (seguridad)
    if (s3Key.includes("..") || s3Key.startsWith("/")) {
      return NextResponse.json(
        {
          error: "INVALID_S3_KEY",
          message: "La clave S3 contiene caracteres no permitidos",
        },
        { status: 400 }
      );
    }

    // Parsear TTL (time to live)
    let ttl = 900; // 15 minutos por defecto
    if (ttlParam) {
      const parsedTtl = parseInt(ttlParam);
      if (isNaN(parsedTtl) || parsedTtl < 60 || parsedTtl > 604800) {
        return NextResponse.json(
          {
            error: "INVALID_TTL",
            message: "TTL debe estar entre 60 y 604800 segundos",
          },
          { status: 400 }
        );
      }
      ttl = parsedTtl;
    }

    // Generar presigned URL
    const downloadUrl = await getPresignedDownloadUrl(s3Key, ttl);
    const expiresTimestamp = Date.now() + ttl * 1000;

    return NextResponse.json(
      {
        success: true,
        data: {
          downloadUrl,
          s3Key,
          expires: expiresTimestamp,
          expiresIn: ttl,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error generating download URL:", error);

    const errorMessage = error instanceof Error ? error.message : String(error);

    // Mapear errores conocidos
    if (errorMessage.includes("S3 bucket name not configured")) {
      return NextResponse.json(
        {
          error: "CONFIG_ERROR",
          message: "El bucket S3 no está configurado",
        },
        { status: 500 }
      );
    }

    if (errorMessage.includes("No existe")) {
      return NextResponse.json(
        {
          error: "NOT_FOUND",
          message: "El archivo no existe en S3",
        },
        { status: 404 }
      );
    }

    if (errorMessage.includes("permiso")) {
      return NextResponse.json(
        {
          error: "ACCESS_DENIED",
          message: "Sin permiso para acceder al archivo",
        },
        { status: 403 }
      );
    }

    return NextResponse.json(
      {
        error: "DOWNLOAD_ERROR",
        message: errorMessage || "Error al generar URL de descarga",
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/files/download
 * Endpoint alternativo usando POST (útil si el s3Key es muy largo)
 *
 * Request Body:
 * {
 *   "s3Key": "uploads/file-uuid.pdf",
 *   "ttl": 900
 * }
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { s3Key, ttl = 900 } = body;

    // Validar parámetros
    if (!s3Key) {
      return NextResponse.json(
        {
          error: "MISSING_REQUIRED_FIELD",
          message: "Campo requerido faltante: s3Key",
        },
        { status: 400 }
      );
    }

    if (typeof s3Key !== "string") {
      return NextResponse.json(
        {
          error: "INVALID_FIELD_TYPE",
          message: "s3Key debe ser un string",
        },
        { status: 400 }
      );
    }

    // Validar que s3Key no sea una ruta relativa (seguridad)
    if (s3Key.includes("..") || s3Key.startsWith("/")) {
      return NextResponse.json(
        {
          error: "INVALID_S3_KEY",
          message: "La clave S3 contiene caracteres no permitidos",
        },
        { status: 400 }
      );
    }

    // Validar TTL
    if (typeof ttl !== "number" || ttl < 60 || ttl > 604800) {
      return NextResponse.json(
        {
          error: "INVALID_TTL",
          message: "TTL debe estar entre 60 y 604800 segundos",
        },
        { status: 400 }
      );
    }

    // Generar presigned URL
    const downloadUrl = await getPresignedDownloadUrl(s3Key, ttl);
    const expiresTimestamp = Date.now() + ttl * 1000;

    return NextResponse.json(
      {
        success: true,
        data: {
          downloadUrl,
          s3Key,
          expires: expiresTimestamp,
          expiresIn: ttl,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error generating download URL:", error);

    const errorMessage = error instanceof Error ? error.message : String(error);

    if (errorMessage.includes("JSON")) {
      return NextResponse.json(
        {
          error: "INVALID_JSON",
          message: "El body debe ser JSON válido",
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        error: "DOWNLOAD_ERROR",
        message: errorMessage || "Error al generar URL de descarga",
      },
      { status: 500 }
    );
  }
}
