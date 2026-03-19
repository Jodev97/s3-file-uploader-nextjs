# S3 File Uploader - Next.js

Una aplicación Next.js moderna para cargar archivos a Amazon S3 con interfaz intuitiva y barra de progreso.

## Características

✅ **Carga de archivos a S3** - Sube cualquier tipo de archivo
✅ **Drag & Drop** - Arrastra archivos directamente a la interfaz
✅ **Barra de progreso** - Visualiza el estado de carga
✅ **Gestión de errores** - Mensajes claros de error
✅ **TypeScript** - Código totalmente tipado
✅ **Tailwind CSS** - Interfaz moderna y responsive
✅ **AWS SDK v3** - Integración con S3

## Requisitos

- Node.js 18+
- Cuenta AWS con acceso a S3
- Bucket S3 creado

## Instalación

1. **Instala las dependencias**

```bash
npm install
```

2. **Configura las variables de entorno**

Copia `.env.example` a `.env.local` y completa tus credenciales AWS:

```bash
cp .env.example .env.local
```

Edita `.env.local`:

```env
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=tu_access_key
AWS_SECRET_ACCESS_KEY=tu_secret_key
NEXT_PUBLIC_S3_BUCKET_NAME=tu-bucket-name
NEXT_PUBLIC_S3_REGION=us-east-1
```

## Uso

### Desarrollo

```bash
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000) en tu navegador.

### Producción

```bash
npm run build
npm start
```

## Estructura del Proyecto

```
project/
├── app/
│   ├── api/
│   │   └── upload/
│   │       └── route.ts          # API endpoint para uploads
│   ├── layout.tsx                # Layout principal
│   ├── page.tsx                  # Página principal
│   └── globals.css               # Estilos globales
├── components/
│   └── FileUploader.tsx           # Componente de carga
├── lib/
│   └── s3.ts                      # Utilidades de S3
├── .env.local                     # Variables de entorno
├── next.config.js                 # Configuración de Next.js
├── tailwind.config.js             # Configuración de Tailwind
└── tsconfig.json                  # Configuración de TypeScript
```

## API Endpoint

### POST `/api/upload`

Carga un archivo a S3.

**Request:**
- `Content-Type: multipart/form-data`
- `file`: El archivo a cargar

**Response (200):**
```json
{
  "success": true,
  "fileName": "uploads/1234567890_file.pdf",
  "message": "Archivo cargado exitosamente a S3"
}
```

**Response (400/500):**
```json
{
  "error": "Descripción del error"
}
```

## Configuración AWS

### 1. Crear un Bucket S3

```powershell
aws s3 mb s3://mi-bucket-name --region us-east-1
```

### 2. Crear un Usuario IAM

1. Ve a IAM Console
2. Crea un nuevo usuario
3. Asigna la política `AmazonS3FullAccess` (o más restringida)
4. Genera Access Key y Secret Key

### 3. Política IAM Recomendada (Restrictiva)

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject",
        "s3:ListBucket",
        "s3:DeleteObject"
      ],
      "Resource": [
        "arn:aws:s3:::mi-bucket-name",
        "arn:aws:s3:::mi-bucket-name/*"
      ]
    }
  ]
}
```

## Scripts Disponibles

- `npm run dev` - Inicia servidor de desarrollo
- `npm run build` - Compila para producción
- `npm start` - Inicia servidor de producción
- `npm run lint` - Ejecuta linter

## Troubleshooting

### Error: "NEXT_PUBLIC_S3_BUCKET_NAME no está configurado"

Asegúrate de que `.env.local` existe y contiene `NEXT_PUBLIC_S3_BUCKET_NAME`.

### Error: "Access Denied" en S3

1. Verifica que las credenciales AWS son correctas
2. Comprueba que el usuario IAM tiene permisos para `s3:PutObject`
3. Asegúrate de que el nombre del bucket es correcto

### Error: "No se pudo cargar el archivo"

1. Revisa la consola del servidor para más detalles
2. Verifica que el bucket existe
3. Comprueba los permisos de AWS

## Licencia

MIT
