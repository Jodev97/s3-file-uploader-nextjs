# System Architecture

## High-Level Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                        CLIENT BROWSER                           │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │        React Components (FileUploader/FileManager)      │   │
│  │        usePresignedUrl Hook - Generate URLs             │   │
│  └──────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
                              ↑↓ HTTPS
                    ┌─────────────────────┐
                    │   Next.js Server    │
                    │                     │
                    │ ┌─────────────────┐ │
                    │ │ API Routes      │ │
                    │ │ /api/upload     │ │
                    │ │ /api/download   │ │
                    │ └─────────────────┘ │
                    │                     │
                    │ ┌─────────────────┐ │
                    │ │ AWS SDK v3      │ │
                    │ │ GetSignedUrl()  │ │
                    │ └─────────────────┘ │
                    └─────────────────────┘
                         ↑↓ HTTP/2
        ┌────────────────────────────────────────────┐
        │         AWS S3 (your-bucket-name)        │
        │                                             │
        │ ┌──────────────────────────────────────┐  │
        │ │ Storage: Multi-Tenant Structure      │  │
        │ │ org-{id}/workspace-{id}/files/{}    │  │
        │ │                                      │  │
        │ │ ├─ Versioning: ENABLED               │  │
        │ │ ├─ Encryption: KMS (CMK)             │  │
        │ │ ├─ Lifecycle: Glacier @ 90 days      │  │
        │ │ └─ Logging: CloudTrail               │  │
        │ └──────────────────────────────────────┘  │
        └────────────────────────────────────────────┘
                         ↓ Encrypt/Decrypt
        ┌────────────────────────────────────────────┐
        │      AWS KMS (alias/your-bucket-name-storage-key)   │
        │                                             │
        │ ├─ Master Key: Customer-Managed           │
        │ ├─ Rotation: Automatic (Annual)           │
        │ ├─ Key Policy: IAM Role Based             │
        │ └─ Audit: CloudTrail Logging              │
        └────────────────────────────────────────────┘
                         ↓ Audit Trail
        ┌────────────────────────────────────────────┐
        │    AWS CloudTrail (Audit Logging)         │
        │                                             │
        │ Every S3/IAM/KMS API Call:                │
        │ ├─ Who: IAM User/Role                      │
        │ ├─ What: Action (PutObject, etc.)          │
        │ ├─ When: Timestamp (UTC)                   │
        │ ├─ Where: Source IP                        │
        │ ├─ Which Resource: S3 Key, KMS Key, etc.   │
        │ └─ Status: Success/Failure + Error Code    │
        └────────────────────────────────────────────┘
                         ↓ Metrics & Logs
        ┌────────────────────────────────────────────┐
        │   CloudWatch (Metrics & Monitoring)       │
        │                                             │
        │ ├─ S3 Bucket Size Metrics                  │
        │ ├─ Request Count (PUT, GET, DELETE)       │
        │ ├─ Error Rates (4xx, 5xx)                  │
        │ ├─ Data Transfer Volume                    │
        │ └─ Custom Dashboards                       │
        └────────────────────────────────────────────┘
```

---

## Request Flow Diagram

### Upload Flow (Presigned URL Generation)

```
1. Browser: POST /api/upload
   Payload: {fileName, fileSize, fileType}
   ↓
2. Next.js API Route
   ├─ Validate: fileName length, fileSize limit
   ├─ Generate: UUID for file ID
   ├─ Build: s3Key = uploads/{uuid}.{ext}
   ├─ Create: PutObjectCommand with KMS encryption
   ├─ Get: Signed URL (15 min TTL) from AWS SDK
   ├─ Save: To DB (optional): PresignedUrl record
   └─ Log: CloudTrail (automatic by AWS SDK)
   ↓
3. AWS S3
   └─ Record: Request in access logs
   ↓
4. Response: 200 OK with {uploadUrl, s3Key, expires}
   ↓
5. Browser: Direct upload to uploadUrl (presigned)
   └─ AWS S3 receives file, encrypts with KMS
   ↓
6. AWS KMS
   ├─ GenerateDataKey call (encrypted)
   └─ Encrypts file with AES-256
   ↓
7. AWS S3
   ├─ Store: Encrypted file
   ├─ Set: Metadata tags (userId, orgId, etc.)
   ├─ Enable: Versioning
   └─ Log: PUT request to CloudTrail
   ↓
8. Success: File stored, encrypted, versioned
```

### Download Flow

```
1. Browser: GET /api/download?s3Key=org-123/...
   ↓
2. Next.js API Route
   ├─ Validate: s3Key format (org prefix)
   ├─ Check: User has access to this s3Key
   ├─ Create: GetObjectCommand with KMS
   ├─ Get: Signed URL (15 min TTL)
   └─ Log: CloudTrail (automatic)
   ↓
3. Response: 200 OK with {downloadUrl}
   ↓
4. Browser: Direct download from downloadUrl (presigned)
   ↓
5. AWS S3
   ├─ Retrieve: Encrypted file
   ├─ Log: GET request to CloudTrail
   └─ Pass: File to browser
   ↓
6. AWS KMS (automatic, transparent)
   ├─ Decrypt: Using customer master key
   └─ Return: Plaintext file
   ↓
7. Browser: Receives decrypted file
   ↓
8. Success: Download complete
```

---

## Data Encryption & Security Layers

### Layer 1: In Transit (HTTPS)
```
Client ←→ HTTPS (TLS 1.2+) ←→ Next.js Server ←→ AWS S3
         256-bit encryption       Presigned URLs
```

### Layer 2: At Rest in S3 (KMS)
```
File Content
   ↓ [Encryption with Master Key]
KMS Customer-Managed Key
   ↓
AES-256 Encrypted File
   ↓
Stored in S3
   ├─ Bucket Key: Enabled (for cost reduction)
   ├─ SSE-KMS: All objects
   └─ Rotation: Annual automatic
```

### Layer 3: Access Control (IAM + Presigned URLs)
```
┌─ IAM Role ─┐
│ Org: prod  │ ──→ Assumes Role ──→ Temporary Credentials
└─ OrgId     ┘                        (15 min STS token)
                                         ↓
                              Presigned URL with:
                              ├─ Specific object key
                              ├─ Time-limited (15 min)
                              ├─ Read or Write only
                              └─ Cryptographic signature
```

### Layer 4: Audit Trail (CloudTrail + DB)
```
Every Operation:
├─ AWS CloudTrail: Permanent audit log
│  └─ Who, What, When, Where, Status
│
├─ PostgreSQL DB: Application audit
│  └─ userId, orgId, workspaceId, action
│
└─ CloudWatch Metrics: Real-time monitoring
   └─ Request counts, error rates, data volume
```

---

## Multi-Tenant Isolation

### S3 Path Structure
```
your-bucket-name/
├── org-550e8400-e29b-41d4-a716-446655440000/
│   ├── workspace-1/
│   │   ├── files/
│   │   │   ├── 123e4567-e89b-12d3-a456-426614174000.pdf
│   │   │   ├── 550e8400-e29b-41d4-a716-446655440001.docx
│   │   │   └── ... (all organization's workspace files)
│   │   └── media/
│   │       └── ... (images, videos, etc.)
│   │
│   └── workspace-2/
│       └── files/
│           └── ... (different workspace, same org)
│
└── org-660e8400-e29b-41d4-a716-446655440001/
    ├── workspace-1/
    │   └── files/
    │       └── ... (different org, no access to org-550e8400)
    │
    └── workspace-2/
        └── files/
            └── ...

Isolation Guarantees:
✓ Org cannot access other org's files (path prefix restriction)
✓ Workspace cannot access other workspace's files (path prefix restriction)
✓ IAM roles scoped to specific org-id (${aws:userid})
✓ Presigned URLs validated against authenticated user's org
```

### Validation Flow
```
User downloads file: org-123/workspace-456/files/abc.pdf

API Route checks:
├─ User.orgId = 123? ✓
├─ User.workspaceId = 456? ✓
├─ s3Key starts with org-123/workspace-456/? ✓
├─ No path traversal (../)? ✓
└─ User hasn't exceeded rate limit? ✓

Result: ✓ Presigned URL generated
Result: ✗ Error 403 Forbidden (if any check fails)
```

---

## Cost Optimization

### Scenario: 100 Users, 10 GB/month per user = 1TB Total

#### Default Configuration
| Component | Qty | Cost/Unit | Monthly |
|-----------|-----|-----------|---------|
| S3 Storage | 1 TB | $23.50/TB | $23.50 |
| S3 PUT | 100K | $0.005/1K | $0.50 |
| S3 GET | 50K | $0.0004/1K | $0.02 |
| KMS Requests | 150K | $0.03/10K | $0.45 |
| Data Transfer | 500 GB | $0.09/GB | $45.00 |
| **Total** | | | **$69.47** |

#### With Lifecycle + Optimization
| Component | Qty | Cost/Unit | Monthly |
|-----------|-----|-----------|---------|
| S3 Standard (0-90d) | 333 GB | $23.50/TB | $7.82 |
| Glacier (90d+) | 667 GB | $4.00/TB | $2.67 |
| S3 PUT | 100K | $0.005/1K | $0.50 |
| S3 GET | 50K | $0.0004/1K | $0.02 |
| KMS Requests | 150K | $0.03/10K | $0.45 |
| Data Transfer | 500 GB | $0.09/GB | $45.00 |
| **Total** | | | **$56.46** |

**Savings: 19% ($13/month)**

#### Advanced Optimization
- **Bucket Keys Enabled:** -99% KMS costs
- **S3 Intelligent-Tiering:** Automatic tier selection
- **CloudFront:** CDN for repeated downloads (-50% transfer)
- **Batch Operations:** Bulk operations at scale

---

## Disaster Recovery & Backup

### Versioning
```
File: org-123/workspace-456/files/report.pdf

Versions:
├─ VersionId: null (current)
│  └─ Content: "Updated report with final data"
│
├─ VersionId: abc123
│  └─ Content: "Previous version - draft"
│
└─ VersionId: def456
   └─ Content: "Original upload"

Restoration:
GET s3://bucket/key?versionId=abc123
↓
Retrieves previous version (all versions retained)
```

### Lifecycle Recovery
```
Timeline:
├─ Days 0-90: Hot (S3 Standard) - Instant restore
├─ Days 90+: Cold (Glacier) - 1-12 hour retrieval
└─ Day 2555: Expiration - Auto-deleted

Recovery SLA by Age:
├─ Last 90 days: <1 second (S3 Standard)
├─ 90-2555 days: 1-12 hours (Glacier expedited)
└─ >2555 days: Not available (deleted)
```

### Backup Procedure (Lambda)
```
Daily Lambda Execution (2 AM UTC):

1. List all objects in bucket
2. Check: Objects older than 7 days?
3. Copy: To backup bucket (s3://your-bucket-name-backup/)
4. Verify: Hash/ETag matches
5. Log: CloudWatch
6. Alert: SNS if failure

Backup Bucket:
├─ Same encryption (KMS)
├─ Different region (for geo-redundancy)
├─ Versioning: Enabled
└─ Access: Restricted to backup role
```

---

## Monitoring & Observability

### CloudWatch Metrics

```
Namespace: AWS/S3
Metric Name: BucketSizeBytes
Statistics:
├─ Sum: Total bucket size
├─ Average: N/A for size
└─ SampleCount: 1 per day

Dimensions:
├─ BucketName: your-bucket-name
└─ StorageType: StandardStorage, GlacierStorage

Alarms:
├─ BucketSize > 5 TB → Alert
├─ ObjectCount > 1M → Warning
└─ ErrorRate 4xx > 5% → Critical
```

### Custom Metrics

```javascript
// Log custom metric from Lambda/API
await cloudwatch.putMetricData({
  Namespace: 'your-bucket-name',
  MetricData: [
    {
      MetricName: 'PresignedUrlGenerated',
      Value: 1,
      Unit: 'Count',
      Timestamp: new Date(),
      Dimensions: [
        {
          Name: 'OrgId',
          Value: orgId
        },
        {
          Name: 'Action',
          Value: 'Upload' // or Download
        }
      ]
    }
  ]
});
```

### CloudTrail Event Example

```json
{
  "eventVersion": "1.05",
  "userIdentity": {
    "type": "IAMUser",
    "arn": "arn:aws:iam::YOUR_ACCOUNT_ID:role/your-bucket-name-api-s3-prod"
  },
  "eventTime": "2024-03-19T14:30:45Z",
  "eventSource": "s3.amazonaws.com",
  "eventName": "PutObject",
  "awsRegion": "us-east-2",
  "sourceIPAddress": "192.0.2.1",
  "requestParameters": {
    "bucketName": "your-bucket-name",
    "key": "org-123/workspace-456/files/abc.pdf"
  },
  "responseElements": null,
  "s3": {
    "bucket": {
      "name": "your-bucket-name",
      "arn": "arn:aws:s3:::your-bucket-name"
    },
    "object": {
      "key": "org-123/workspace-456/files/abc.pdf",
      "size": 5242880,
      "sequencer": "0055AED6DCD90281E5"
    }
  },
  "requestId": "C3D92B7B9D3F1234",
  "hostId": "8cLeGAmw2OhYMZv7/5Yc6SJE4syPXpQh6Si1Z7LaKsUGVxRKidHPZLJeWlG4OpDA==",
  "x-amz-server-side-encryption": "aws:kms",
  "x-amz-server-side-encryption-aws-kms-key-id": "arn:aws:kms:us-east-2:YOUR_ACCOUNT_ID:key/YOUR_KEY_ID"
}
```

---

## Scaling Considerations

### High-Volume Upload Scenario

```
Current: 1 million files/month
Target: 1 billion files/month (1000x increase)

Adjustments:

1. S3 Partitioning
   Current: org-{id}/workspace-{id}/files/
   Problem: S3 limits are per-prefix

   Solution: Add random prefix sharding
   New: org-{id}/workspace-{id}/files/{rand}/{rand}/file-{uuid}

   Benefit: Distributes across multiple partitions
   Limit: 3,500 PUT/sec per partition

2. Presigned URL Caching
   Current: Generate fresh URL each time

   Solution: Cache URLs with 5-min TTL
   Benefit: Reduces API calls by 67%

   Drawback: Slightly less fresh security context

3. KMS Optimization
   Current: GenerateDataKey per file
   Limit: 1,000 requests/sec shared across account

   Solution: Use Envelope Encryption
   Benefits:
   ├─ Encrypt plaintext with data key
   ├─ Encrypt data key once with master key
   └─ Massive throughput improvement

4. S3 Request Rate
   Limit: 3,500 PUT + 5,500 GET per partition
   Solution: Multi-partition naming (see #1)

5. Lambda Concurrency
   Current: 100 concurrent functions
   Limit: Not enough for 1B requests

   Solution: Request reserved concurrency increase
   Or: Use SQS queue to batch requests

6. Database (if using Prisma)
   Problem: Single database bottleneck

   Solution: Read replicas for audit reads
   Or: Use DynamoDB for audit logging (higher throughput)
```

### Multi-Region Deployment

```
Primary: us-east-2
├─ your-bucket-name bucket
├─ your-bucket-name-storage-key KMS
└─ your-bucket-name-postgres database

Secondary: eu-west-1
├─ Replication bucket (read-only)
├─ Replicated KMS key
└─ Failover database (standby)

Replication Configuration:
├─ Enable: S3 Cross-Region Replication
├─ Rules: All objects in org-* paths
├─ RTC: Replication Time Control (<15 min)
├─ Metrics: Enabled and monitored
└─ Failover: Automatic DNS switch on primary failure
```

---

## Security Compliance

### Data Residency
```
GDPR: All data in eu-west-1 bucket
HIPAA: Encryption with CMK + audit trail
SOC 2: CloudTrail logging + monitoring
PCI-DSS: Network isolation + IAM
```

### Encryption Keys
```
Master Key (CMK):
├─ Stored: AWS KMS hardware (FIPS 140-2 Level 2)
├─ Rotation: Annual automatic
├─ Audit: Every use logged in CloudTrail
├─ Deletion: 30-day grace period (reversible)
└─ Access: Only via IAM policy
```

### Access Audit
```
Query Example:
aws athena start-query-execution \
  --query-string "
    SELECT eventTime, userIdentity.arn, eventName, s3.object.key
    FROM s3_access_logs
    WHERE s3.bucket.name = 'your-bucket-name'
    AND eventTime > '2024-01-01'
    ORDER BY eventTime DESC
  "
```

---

## Troubleshooting Guide

### Issue: "Access Denied" on S3 Upload
```
Diagnosis:
1. Check: IAM role has s3:PutObject permission
2. Check: Resource ARN matches (org-{id}/*)
3. Check: KMS key allows role to GenerateDataKey
4. Check: Presigned URL hasn't expired
5. Check: Bucket policy doesn't deny

Solution:
├─ Verify IAM policy (see setup-iam-roles.ps1)
├─ Verify KMS key policy includes role
├─ Regenerate presigned URL
└─ Check CloudTrail for detailed error
```

### Issue: "RequestTimeTooSkewed" Error
```
Cause: Client system clock is off by >15 minutes
Diagnosis: Compare client time with AWS time
Solution:
├─ Sync system clock
├─ Check: NTP service is running
└─ Verify: Timezone settings
```

### Issue: High KMS Costs
```
Diagnosis:
├─ Check: Number of GenerateDataKey calls
├─ Check: Bucket Key is enabled?
├─ Check: Redundant encryption operations?

Solution:
├─ Enable Bucket Keys (99% cost reduction)
├─ Cache presigned URLs
├─ Use batch operations for bulk tasks
└─ Consider Envelope Encryption for high volume
```

---

**Version:** 1.0
**Last Updated:** March 2025
**Status:** Production Ready
