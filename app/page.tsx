'use client';

import FileManagerIntegrated from '@/components/FileManagerIntegrated';

export default function Home() {
  return (
    <main className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 py-12 px-4">
      <FileManagerIntegrated
        title="Gestor de Archivos S3"
        showTabs={true}
      />

      {/* Información de configuración */}
      <div className="max-w-4xl mx-auto mt-12">
        <div className="bg-white rounded-lg shadow-sm p-6 border border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">
            📋 Requisitos de Configuración
          </h3>
          <div className="grid md:grid-cols-2 gap-6">
            <div>
              <p className="text-sm font-medium text-gray-700 mb-3">
                Variables de Entorno Requeridas:
              </p>
              <ul className="space-y-2 text-sm text-gray-600">
                <li className="flex items-start">
                  <span className="text-blue-600 mr-2">✓</span>
                  <code className="bg-gray-100 px-2 py-1 rounded">AWS_ACCESS_KEY_ID</code>
                </li>
                <li className="flex items-start">
                  <span className="text-blue-600 mr-2">✓</span>
                  <code className="bg-gray-100 px-2 py-1 rounded">AWS_SECRET_ACCESS_KEY</code>
                </li>
                <li className="flex items-start">
                  <span className="text-blue-600 mr-2">✓</span>
                  <code className="bg-gray-100 px-2 py-1 rounded">NEXT_PUBLIC_S3_BUCKET_NAME</code>
                </li>
                <li className="flex items-start">
                  <span className="text-blue-600 mr-2">✓</span>
                  <code className="bg-gray-100 px-2 py-1 rounded">AWS_REGION</code>
                </li>
              </ul>
            </div>
            <div>
              <p className="text-sm font-medium text-gray-700 mb-3">
                Características:
              </p>
              <ul className="space-y-2 text-sm text-gray-600">
                <li className="flex items-start">
                  <span className="text-green-600 mr-2">✓</span>
                  Upload directo a S3 con progreso
                </li>
                <li className="flex items-start">
                  <span className="text-green-600 mr-2">✓</span>
                  URLs presignadas para descarga (15 min)
                </li>
                <li className="flex items-start">
                  <span className="text-green-600 mr-2">✓</span>
                  Encriptación KMS (AES-256)
                </li>
                <li className="flex items-start">
                  <span className="text-green-600 mr-2">✓</span>
                  Enlaces compartibles (1 hora)
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-6 p-4 bg-amber-50 border border-amber-200 rounded-lg">
            <p className="text-sm text-amber-900">
              <strong>⚠️ Nota:</strong> Asegúrate de que tu bucket S3 esté configurado con
              encriptación KMS y que tu rol IAM tenga permisos para s3:GetObject, s3:PutObject,
              s3:DeleteObject y acceso a la clave KMS.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
