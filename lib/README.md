# lib/ Directory

Utility libraries and helper functions for the application.

## Files

### `s3.ts` - AWS S3 Operations

Complete AWS S3 integration library with file upload, download, and presigned URL generation.

#### Functions

##### `uploadToS3(buffer, fileName, fileType)`

Direct file upload to S3 bucket.

```typescript
import { uploadToS3 } from '@/lib/s3';

const buffer = await file.arrayBuffer();
const s3Key = await uploadToS3(buffer, 'document.pdf', 'application/pdf');
// Returns: "uploads/550e8400-e29b-41d4-a716-446655440000.pdf"
```

**Parameters:**
- `buffer` (ArrayBuffer): File content
- `fileName` (string): Original file name (max 255 chars)
- `fileType` (string): MIME type (e.g., "application/pdf")

**Returns:**
- `string`: S3 key of uploaded file

**Throws:**
- Error if file exceeds 5GB
- Error if file name contains invalid characters
- Error if S3 bucket not configured
- Error if upload fails

**Environment Variables Required:**
- `NEXT_PUBLIC_S3_BUCKET_NAME`: S3 bucket name
- `AWS_REGION`: AWS region
- `AWS_ACCESS_KEY_ID`: AWS credentials
- `AWS_SECRET_ACCESS_KEY`: AWS credentials

---

##### `getPresignedUploadUrl(fileName, fileType, expiresIn)`

Generates a presigned URL for browser-based uploads (client → S3 directly).

```typescript
import { getPresignedUploadUrl } from '@/lib/s3';

const { uploadUrl, s3Key } = await getPresignedUploadUrl(
  'document.pdf',
  'application/pdf',
  900 // 15 minutes
);

// Use uploadUrl to upload directly from client
// Browser can PUT file to uploadUrl without AWS credentials
```

**Parameters:**
- `fileName` (string): File name for S3 key generation
- `fileType` (string): MIME type
- `expiresIn` (number, optional): URL expiration in seconds (default: 900 = 15 min)

**Returns:**
```typescript
{
  uploadUrl: string,    // S3 presigned URL
  s3Key: string        // S3 object key
}
```

**Use Cases:**
- **Recommended:** Upload large files from browser without server handling
- **Benefits:** Server doesn't process file bytes, reduced bandwidth, faster uploads
- **Security:** URL is time-limited and scope-limited to single object

---

##### `getPresignedDownloadUrl(s3Key, expiresIn)`

Generates a presigned URL for secure file downloads.

```typescript
import { getPresignedDownloadUrl } from '@/lib/s3';

const downloadUrl = await getPresignedDownloadUrl(
  'uploads/550e8400-e29b-41d4-a716-446655440000.pdf',
  900 // 15 minutes
);

// Share downloadUrl with users
// They can download without AWS credentials
```

**Parameters:**
- `s3Key` (string): S3 object key
- `expiresIn` (number, optional): URL expiration in seconds (default: 900 = 15 min)

**Returns:**
- `string`: S3 presigned download URL

**Use Cases:**
- Generate temporary download links
- Share files with external users
- Control access via time-limited URLs

---

##### `deleteFromS3(s3Key)`

Permanently deletes a file from S3 bucket.

```typescript
import { deleteFromS3 } from '@/lib/s3';

await deleteFromS3('uploads/550e8400-e29b-41d4-a716-446655440000.pdf');
```

**Parameters:**
- `s3Key` (string): S3 object key to delete

**Returns:**
- `void`

**Note:**
- **Versioning:** If versioning enabled, creates a delete marker instead of permanent deletion
- **Recovery:** Previous versions can still be recovered from version history

---

## Configuration

### Required Environment Variables

```env
# AWS Credentials
AWS_REGION=us-east-2
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key

# S3 Bucket
NEXT_PUBLIC_S3_BUCKET_NAME=your-bucket-name

# KMS Encryption (Optional)
AWS_KMS_KEY_ID=alias/your-bucket-name-storage-key

# Presigned URL Limits (Optional)
PRESIGNED_URL_TTL=900                # 15 minutes
MAX_URLS_PER_HOUR=100               # Rate limit
MAX_CONCURRENT_URLS=5               # Concurrent limit
```

### Encryption

**Without KMS:**
```typescript
// Uses AES256 (AWS-managed encryption)
ServerSideEncryption: "AES256"
```

**With KMS:**
```typescript
// Uses customer-managed key (recommended for security)
ServerSideEncryption: "aws:kms"
SSEKMSKeyId: "arn:aws:kms:region:account:key/key-id"
```

---

## Usage Examples

### Example 1: Upload via API Route

**API Route: `/app/api/upload/route.ts`**

```typescript
import { uploadToS3 } from '@/lib/s3';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;

    const buffer = await file.arrayBuffer();
    const s3Key = await uploadToS3(buffer, file.name, file.type);

    return NextResponse.json({
      success: true,
      s3Key,
      message: 'File uploaded successfully'
    });
  } catch (error) {
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  }
}
```

### Example 2: Presigned Upload from Client

**Client Component:**

```typescript
async function uploadFile(file: File) {
  // 1. Get presigned URL from API
  const urlResponse = await fetch('/api/get-upload-url', {
    method: 'POST',
    body: JSON.stringify({
      fileName: file.name,
      fileType: file.type
    })
  });

  const { uploadUrl, s3Key } = await urlResponse.json();

  // 2. Upload directly to S3 using presigned URL
  const uploadResponse = await fetch(uploadUrl, {
    method: 'PUT',
    body: file,
    headers: {
      'Content-Type': file.type
    }
  });

  if (uploadResponse.ok) {
    console.log('Upload successful:', s3Key);
  }
}
```

### Example 3: Generate Download Link

```typescript
import { getPresignedDownloadUrl } from '@/lib/s3';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const s3Key = searchParams.get('s3Key');

  if (!s3Key) {
    return NextResponse.json(
      { error: 'S3 key required' },
      { status: 400 }
    );
  }

  try {
    const downloadUrl = await getPresignedDownloadUrl(s3Key, 900);
    return NextResponse.json({ downloadUrl });
  } catch (error) {
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  }
}
```

---

## Validation & Error Handling

### File Validation

The library validates:
- **Size:** Max 5GB
- **Name Length:** Max 255 characters
- **Dangerous Characters:** Blocks `< > : " | ? * \0`
- **File Type:** Must be specified

### Error Messages

| Error | Cause | Solution |
|-------|-------|----------|
| "Archivo excede el límite de tamaño (máx 5GB)" | File too large | Reduce file size or increase limit |
| "El nombre de archivo demasiado largo" | Filename > 255 chars | Shorten filename |
| "El nombre contiene caracteres no permitidos" | Invalid characters in name | Remove special characters |
| "Sin permiso para acceder al bucket S3" | AccessDenied | Check IAM permissions |
| "El bucket S3 no existe" | NoSuchBucket | Verify bucket name and region |

---

## Best Practices

### 1. Use Presigned URLs for Large Files

```typescript
// Bad: Upload entire file through server
const buffer = await request.arrayBuffer();
await uploadToS3(buffer, fileName, fileType); // Server processes bytes

// Good: Use presigned URL
const { uploadUrl } = await getPresignedUploadUrl(fileName, fileType);
// Client uploads directly to S3
```

### 2. Set Appropriate TTL for Presigned URLs

```typescript
// Short-lived for sensitive operations
getPresignedDownloadUrl(s3Key, 300);  // 5 minutes

// Longer-lived for regular downloads
getPresignedDownloadUrl(s3Key, 3600); // 1 hour
```

### 3. Validate File Metadata

```typescript
// Always validate before upload
if (!fileName || !fileType) {
  throw new Error('Missing required metadata');
}

// Check file size before upload
if (fileSize > 5 * 1024 * 1024 * 1024) {
  throw new Error('File too large');
}
```

### 4. Handle Encryption

```typescript
// Enable KMS encryption for sensitive data
AWS_KMS_KEY_ID=alias/my-key

// Or use AWS-managed keys
AWS_KMS_KEY_ID=undefined // Falls back to AES256
```

### 5. Log Operations

```typescript
try {
  const s3Key = await uploadToS3(buffer, fileName, fileType);
  console.log(`File uploaded: ${fileName} → ${s3Key}`);
} catch (error) {
  console.error(`Upload failed for ${fileName}:`, error.message);
  // Log to monitoring system (Sentry, DataDog, etc.)
}
```

---

## Security Considerations

### ✅ Secure Practices

- ✅ Presigned URLs expire automatically
- ✅ File names sanitized (no path traversal)
- ✅ File size validated (prevent DOS)
- ✅ KMS encryption for sensitive data
- ✅ CloudTrail logging of all operations
- ✅ IAM role-based access control

### ⚠️ Be Careful With

- ⚠️ Don't expose AWS credentials in client code
- ⚠️ Don't set excessive presigned URL TTL
- ⚠️ Don't skip file validation
- ⚠️ Don't store unencrypted sensitive files
- ⚠️ Always validate S3 keys server-side

---

## Troubleshooting

### "S3 bucket name not configured"

**Cause:** `NEXT_PUBLIC_S3_BUCKET_NAME` environment variable not set

**Solution:**
```bash
# In .env.local
NEXT_PUBLIC_S3_BUCKET_NAME=your-bucket-name-name
```

### "Access Denied" uploading to S3

**Cause:** IAM credentials lack S3 permissions

**Solution:**
```json
{
  "Effect": "Allow",
  "Action": ["s3:PutObject"],
  "Resource": "arn:aws:s3:::bucket-name/*"
}
```

### Presigned URL expires too quickly

**Cause:** `expiresIn` parameter too low

**Solution:**
```typescript
// Increase TTL (max 7 days = 604800 seconds)
getPresignedUploadUrl(fileName, fileType, 3600); // 1 hour
```

---

## Additional Functions

### `listS3Files(prefix?)`

Lists all files in S3 bucket (requires ListBucket permission).

```typescript
import { listS3Files } from '@/lib/s3';

const files = await listS3Files('uploads/');
// Returns:
// [
//   { key: "uploads/file1.pdf", size: 1024000, modified: Date },
//   { key: "uploads/file2.docx", size: 2048000, modified: Date }
// ]
```

### `getS3FileMetadata(s3Key)`

Gets file metadata from S3 (size, content-type, last-modified).

```typescript
import { getS3FileMetadata } from '@/lib/s3';

const metadata = await getS3FileMetadata('uploads/document.pdf');
// Returns:
// {
//   key: "uploads/document.pdf",
//   size: 5242880,
//   contentType: "application/pdf",
//   lastModified: Date
// }
```

---

## Complete API Reference

| Function | Purpose | Use Case |
|----------|---------|----------|
| `uploadToS3()` | Direct server upload | Small files via API |
| `getPresignedUploadUrl()` | Browser-based upload | Large files, direct S3 upload |
| `getPresignedDownloadUrl()` | Secure download link | Share files with TTL limit |
| `deleteFromS3()` | Delete files | Remove files from bucket |
| `listS3Files()` | List bucket contents | File browser, inventory |
| `getS3FileMetadata()` | Get file info | Display file size, type |

---

## Related Files

- [route.ts](/app/api/upload/route.ts) - Upload API endpoint
- [download/route.ts](/app/api/files/download/route.ts) - Download API endpoint
- [.env.example](/.env.example) - Environment configuration
- [README_ENGLISH.md](/README_ENGLISH.md) - API documentation
- [ARCHITECTURE.md](/ARCHITECTURE.md) - System design
