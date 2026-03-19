import { NextRequest, NextResponse } from 'next/server';
import { uploadToS3 } from '@/lib/s3';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json(
        { error: 'No se proporcionó archivo' },
        { status: 400 }
      );
    }

    const buffer = await file.arrayBuffer();
    const fileName = await uploadToS3(buffer, file.name, file.type);

    return NextResponse.json(
      {
        success: true,
        fileName,
        message: 'Archivo cargado exitosamente a S3'
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error uploading file:', error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Error al cargar el archivo'
      },
      { status: 500 }
    );
  }
}
