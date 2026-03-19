// app/api/files/list/route.ts
// API endpoint to list files in S3 bucket

import { NextRequest, NextResponse } from "next/server";
import { listS3Files } from "@/lib/s3";

/**
 * GET /api/files/list
 * Lists all files in the S3 bucket
 *
 * Query Parameters:
 * - prefix (optional): Filter by prefix (default: "uploads/")
 *
 * Response:
 * {
 *   "success": true,
 *   "data": {
 *     "files": [
 *       {
 *         "key": "uploads/file-uuid.pdf",
 *         "size": 1024000,
 *         "modified": "2024-03-19T10:30:00Z",
 *         "fileName": "file-uuid.pdf"
 *       }
 *     ]
 *   }
 * }
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const prefix = searchParams.get("prefix") || "uploads/";

    // List files from S3
    const files = await listS3Files(prefix);

    // Format files for frontend
    const formattedFiles = files.map((file) => ({
      key: file.key,
      size: file.size,
      modified: file.modified.toISOString(),
      fileName: file.key.split("/").pop() || file.key,
    }));

    return NextResponse.json(
      {
        success: true,
        data: {
          files: formattedFiles,
          count: formattedFiles.length,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error listing files:", error);

    const errorMessage = error instanceof Error ? error.message : String(error);

    if (errorMessage.includes("not configured")) {
      return NextResponse.json(
        {
          error: "CONFIG_ERROR",
          message: "El bucket S3 no está configurado",
        },
        { status: 500 }
      );
    }

    if (errorMessage.includes("AccessDenied")) {
      return NextResponse.json(
        {
          error: "ACCESS_DENIED",
          message: "Sin permiso para listar archivos",
        },
        { status: 403 }
      );
    }

    return NextResponse.json(
      {
        error: "LIST_ERROR",
        message: errorMessage || "Error al listar archivos",
      },
      { status: 500 }
    );
  }
}
