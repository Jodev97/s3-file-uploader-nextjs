# AWS S3 File Management System

A production-ready, multi-tenant file upload/download system with comprehensive AWS S3 integration, KMS encryption, IAM security, and audit logging.

## 🎯 Project Overview

This project demonstrates enterprise-grade AWS S3 implementation with:
- **Secure File Uploads** via presigned URLs with 15-minute TTL
- **Multi-Tenant Architecture** with org/workspace isolation
- **End-to-End Encryption** using AWS KMS customer-managed keys
- **Complete Audit Trails** with PostgreSQL logging
- **IAM Role Management** for external service access
- **Lifecycle Management** for cost optimization
- **Versioning & Recovery** for data protection

### Tech Stack
- **Frontend:** Next.js 14, React 18, Tailwind CSS, TypeScript
- **Backend:** Next.js API Routes, AWS SDK v3
- **Storage:** Amazon S3 with KMS encryption
- **Database:** PostgreSQL with Prisma ORM
- **Infrastructure:** AWS IAM, KMS, S3, CloudTrail, CloudWatch

---

## 📋 AWS S3 Configuration Overview

### 1. **S3 Bucket Setup**

**Bucket Name:** `your-bucket-name`

**Features Configured:**

#### Versioning
```bash
# Enable object versioning for data recovery
aws s3api put-bucket-versioning \
  --bucket your-bucket-name \
  --versioning-configuration Status=Enabled
```
- **Benefit:** Recover previous versions of files
- **Cost Impact:** Stores all versions; use lifecycle to manage retention

#### Server-Side Encryption (KMS)
```bash
# Enable KMS encryption at rest
aws s3api put-bucket-encryption \
  --bucket your-bucket-name \
  --server-side-encryption-configuration '{
    "Rules": [{
      "ApplyServerSideEncryptionByDefault": {
        "SSEAlgorithm": "aws:kms",
        "KMSMasterKeyID": "arn:aws:kms:us-east-2:ACCOUNT_ID:key/KEY_ID"
      },
      "BucketKeyEnabled": true
    }]
  }'
```
- **Algorithm:** AES-256 with AWS KMS
- **Key Management:** Customer-managed key (CMK)
- **Bucket Key:** Enabled for reduced KMS costs

#### Lifecycle Policies
```json
{
  "Rules": [
    {
      "Id": "archive-old-files",
      "Status": "Enabled",
      "Transitions": [
        {
          "Days": 90,
          "StorageClass": "GLACIER"
        }
      ],
      "Expiration": {
        "Days": 2555
      }
    }
  ]
}
```
- **Day 0-90:** Hot storage (S3 Standard) - Fast access, higher cost
- **Day 90+:** Glacier - Archive storage, reduced cost, slow access
- **Day 2555 (7 years):** Automatic deletion

#### Object Tagging (Cost Allocation)
```bash
# Tags applied to all uploads
Metadata:
  - original-filename: {base64-encoded name}
  - user-id: {uuid}
  - org-id: {uuid}
  - workspace-id: {id}
  - upload-date: {ISO 8601 timestamp}
```
- **Benefit:** Track costs per org/workspace
- **Reporting:** Query by tags in AWS Cost Explorer

---

### 2. **KMS Customer-Managed Key Setup**

**Key Alias:** `alias/your-kms-key`

#### Create the Key
```bash
aws kms create-key \
  --description "Encryption key for your-bucket-name S3 storage" \
  --key-usage ENCRYPT_DECRYPT \
  --origin AWS_KMS \
  --region us-east-2
```

#### Key Policy Configuration
```json
{
  "Sid": "Enable IAM Policies",
  "Effect": "Allow",
  "Principal": {
    "AWS": "arn:aws:iam::ACCOUNT_ID:root"
  },
  "Action": "kms:*",
  "Resource": "*"
}
```

#### Key Rotation
- **Automatic Rotation:** Enabled (yearly)
- **Impact:** AWS manages rotation transparently
- **Cost:** No additional charge

#### Permissions for S3 Bucket
```json
{
  "Sid": "Allow S3 to use the key",
  "Effect": "Allow",
  "Principal": {
    "Service": "s3.amazonaws.com"
  },
  "Action": [
    "kms:Decrypt",
    "kms:GenerateDataKey",
    "kms:DescribeKey"
  ],
  "Resource": "*"
}
```

#### Permissions for IAM Roles
```json
{
  "Sid": "Allow roles to encrypt/decrypt",
  "Effect": "Allow",
  "Principal": {
    "AWS": [
      "arn:aws:iam::ACCOUNT_ID:role/your-bucket-name-api-s3-prod",
      "arn:aws:iam::ACCOUNT_ID:role/your-bucket-name-backup-s3-prod",
      "arn:aws:iam::ACCOUNT_ID:role/your-bucket-name-monitoring-s3-prod"
    ]
  },
  "Action": [
    "kms:Decrypt",
    "kms:GenerateDataKey",
    "kms:DescribeKey"
  ],
  "Resource": "*"
}
```

---

### 3. **IAM User & Role Setup for External Services**

#### Three Specialized Roles

##### Role 1: `your-bucket-name-api-s3-prod` (API Server)
**Purpose:** EC2 instance or ECS task uploading/downloading files

**Trust Relationship:**
```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": {
      "Service": "ec2.amazonaws.com"
    },
    "Action": "sts:AssumeRole"
  }]
}
```

**Inline Policy - S3 Access:**
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ListOrgBuckets",
      "Effect": "Allow",
      "Action": ["s3:ListBucket"],
      "Resource": "arn:aws:s3:::your-bucket-name",
      "Condition": {
        "StringLike": {
          "s3:prefix": ["org-${aws:userid}/*"]
        }
      }
    },
    {
      "Sid": "GetPutDeleteObjects",
      "Effect": "Allow",
      "Action": [
        "s3:GetObject",
        "s3:PutObject",
        "s3:DeleteObject",
        "s3:GetObjectVersion"
      ],
      "Resource": "arn:aws:s3:::your-bucket-name/org-${aws:userid}/*"
    },
    {
      "Sid": "KmsPermissions",
      "Effect": "Allow",
      "Action": [
        "kms:Decrypt",
        "kms:GenerateDataKey",
        "kms:DescribeKey"
      ],
      "Resource": "arn:aws:kms:us-east-2:ACCOUNT_ID:key/KEY_ID"
    }
  ]
}
```

**Instance Profile:** Attach to EC2 instance
```bash
# Create instance profile
aws iam create-instance-profile \
  --instance-profile-name your-bucket-name-api-s3-prod-profile

# Attach role
aws iam add-role-to-instance-profile \
  --instance-profile-name your-bucket-name-api-s3-prod-profile \
  --role-name your-bucket-name-api-s3-prod

# Launch EC2 with profile
aws ec2 run-instances \
  --iam-instance-profile Name=your-bucket-name-api-s3-prod-profile \
  --image-id ami-xxxxx \
  --instance-type t3.micro
```

---

##### Role 2: `your-bucket-name-backup-s3-prod` (Lambda Backup Service)
**Purpose:** Lambda function performing daily backups

**Trust Relationship:**
```json
{
  "Effect": "Allow",
  "Principal": {
    "Service": "lambda.amazonaws.com"
  },
  "Action": "sts:AssumeRole"
}
```

**Inline Policy:**
```json
{
  "Statement": [
    {
      "Sid": "BackupListAndRead",
      "Effect": "Allow",
      "Action": [
        "s3:ListBucket",
        "s3:GetObject",
        "s3:GetObjectVersion",
        "s3:ListBucketVersions"
      ],
      "Resource": [
        "arn:aws:s3:::your-bucket-name",
        "arn:aws:s3:::your-bucket-name/*"
      ]
    },
    {
      "Sid": "BackupToGlacier",
      "Effect": "Allow",
      "Action": [
        "s3:PutLifecycleConfiguration",
        "s3:GetLifecycleConfiguration",
        "s3:GetBucketVersioning"
      ],
      "Resource": "arn:aws:s3:::your-bucket-name"
    },
    {
      "Sid": "CloudWatchLogs",
      "Effect": "Allow",
      "Action": [
        "logs:CreateLogGroup",
        "logs:CreateLogStream",
        "logs:PutLogEvents"
      ],
      "Resource": "arn:aws:logs:us-east-2:ACCOUNT_ID:log-group:/aws/lambda/*"
    },
    {
      "Sid": "KmsDecrypt",
      "Effect": "Allow",
      "Action": [
        "kms:Decrypt",
        "kms:GenerateDataKey",
        "kms:DescribeKey"
      ],
      "Resource": "arn:aws:kms:us-east-2:ACCOUNT_ID:key/KEY_ID"
    }
  ]
}
```

**Lambda Environment:**
```json
{
  "BUCKET_NAME": "your-bucket-name",
  "BACKUP_SCHEDULE": "cron(0 2 * * ? *)"
}
```

---

##### Role 3: `your-bucket-name-monitoring-s3-prod` (Metrics & Monitoring)
**Purpose:** CloudWatch monitoring and metrics collection

**Trust Relationship:**
```json
{
  "Effect": "Allow",
  "Principal": {
    "Service": "lambda.amazonaws.com"
  },
  "Action": "sts:AssumeRole"
}
```

**Inline Policy:**
```json
{
  "Statement": [
    {
      "Sid": "MetricsOnly",
      "Effect": "Allow",
      "Action": [
        "s3:GetBucketLocation",
        "s3:GetBucketVersioning",
        "s3:GetBucketLogging",
        "s3:GetBucketACL",
        "s3:ListBucket"
      ],
      "Resource": "arn:aws:s3:::your-bucket-name"
    },
    {
      "Sid": "CloudWatchMetrics",
      "Effect": "Allow",
      "Action": [
        "cloudwatch:PutMetricData",
        "logs:CreateLogGroup",
        "logs:CreateLogStream",
        "logs:PutLogEvents"
      ],
      "Resource": "*"
    },
    {
      "Sid": "NoDirectFileAccess",
      "Effect": "Deny",
      "Action": [
        "s3:GetObject",
        "s3:PutObject",
        "s3:DeleteObject"
      ],
      "Resource": "arn:aws:s3:::your-bucket-name/*"
    }
  ]
}
```

---

#### IAM User for External Applications

**Use Case:** Third-party application needing S3 access

```bash
# Create user
aws iam create-user --user-name external-app-s3-user

# Generate credentials
aws iam create-access-key --user-name external-app-s3-user
# Response includes: AccessKeyId, SecretAccessKey

# Create inline policy
aws iam put-user-policy \
  --user-name external-app-s3-user \
  --policy-name external-app-s3-policy \
  --policy-document file://external-policy.json
```

**External App Policy:**
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "UploadOnly",
      "Effect": "Allow",
      "Action": [
        "s3:PutObject"
      ],
      "Resource": "arn:aws:s3:::your-bucket-name/external-uploads/*"
    },
    {
      "Sid": "ReadOwnFiles",
      "Effect": "Allow",
      "Action": [
        "s3:GetObject"
      ],
      "Resource": "arn:aws:s3:::your-bucket-name/external-uploads/*"
    },
    {
      "Sid": "KmsEncryption",
      "Effect": "Allow",
      "Action": [
        "kms:Decrypt",
        "kms:GenerateDataKey",
        "kms:DescribeKey"
      ],
      "Resource": "arn:aws:kms:us-east-2:ACCOUNT_ID:key/KEY_ID"
    }
  ]
}
```

---

## 🔐 Security Architecture

### Layer 1: IAM Access Control
- **Principle:** Least privilege access
- **Method:** Role-based access with resource-specific permissions
- **Enforcement:** IAM policies restrict by S3 path prefix

### Layer 2: KMS Encryption
- **Algorithm:** AES-256 with AWS-managed keys
- **Scope:** All data at rest in S3
- **Management:** Annual key rotation, audit trail

### Layer 3: Presigned URLs
- **TTL:** 15 minutes (configurable)
- **Scope:** Single object, read-only or write-only
- **Validation:** User/org/workspace isolation

### Layer 4: Audit Logging
- **CloudTrail:** All S3 API calls logged
- **Database:** Presigned URL generation logged
- **Rate Limiting:** 100 URLs/hour per user
- **Concurrent:** Max 5 active presigned URLs

### Layer 5: Data Isolation
- **Multi-Tenant:** `org-{id}/workspace-{id}/` prefix structure
- **Validation:** S3 key ownership verified before generating presigned URL
- **Cross-Tenant:** Cryptographic isolation via path prefix

---

## 🚀 Quick Start

### 1. Install Dependencies
```bash
cd project
pnpm install
```

### 2. Set Environment Variables
```bash
cp .env.example .env.local
# Edit .env.local with your AWS credentials and bucket name
```

### 3. Configure AWS Resources
```bash
# From SetupIam root directory:
# 1. Create S3 bucket (manual or via console)
# 2. Create KMS key (manual or via console)
# 3. Run IAM setup
.\setup-iam-roles.ps1 -Environment prod -Region us-east-2

# 4. Configure bucket
.\setup-s3-bucket.ps1 -BucketName your-bucket-name
```

### 4. Set Database (Optional)
```bash
# If using audit logging with PostgreSQL
DATABASE_URL="postgresql://user:password@localhost:5432/your-bucket-name"
npx prisma migrate dev
```

### 5. Run Development Server
```bash
npm run dev
# Open http://localhost:3000
```

---

## 📁 Project Structure

```
project/
├── app/
│   ├── api/
│   │   └── files/upload/
│   │       └── route.ts          # S3 presigned URL generation
│   ├── layout.tsx                 # Root layout
│   ├── page.tsx                   # Home page
│   └── globals.css                # Global styles
├── components/
│   ├── FileUploader.tsx           # Drag-and-drop upload widget
│   └── FileManager.tsx            # File management UI
├── hooks/
│   └── usePresignedUrl.ts         # S3 presigned URL hook
├── lib/
│   └── s3.ts                      # S3 utilities (create if needed)
├── .env.example                   # Environment template
├── package.json
├── tsconfig.json
├── next.config.js
└── tailwind.config.js
```

---

## 📊 AWS S3 Cost Estimation

### Example: 1TB Monthly Upload

| Component | Metric | Monthly Cost |
|-----------|--------|--------------|
| **S3 Storage** (Standard) | 1,000 GB | $23.50 |
| **S3 Requests** (PUT) | 1,000,000 | $5.00 |
| **S3 Requests** (GET) | 500,000 | $0.20 |
| **KMS** | 100,000 requests | $20.00 |
| **Data Transfer** | 500 GB egress | $45.00 |
| **Glacier** (after 90 days) | 2,000 GB (avg) | $4.00 |
| **Total** | | **~$97.70** |

### Cost Optimization
- **Lifecycle Policies:** Archive to Glacier after 90 days (-60% storage cost)
- **Bucket Keys:** Reduce KMS costs by 99% on encryption
- **S3 Intelligent-Tiering:** Automatic class transitions
- **Batch Operations:** Bulk tagging/metadata updates

---

## 📝 API Endpoints

### POST /api/files/upload
Generate presigned URL for uploading a file

**Request:**
```json
{
  "fileName": "document.pdf",
  "fileSize": 5242880,
  "fileType": "application/pdf"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "uploadUrl": "https://your-bucket-name.s3.us-east-2.amazonaws.com/...",
    "s3Key": "uploads/550e8400-e29b-41d4-a716-446655440000.pdf",
    "expires": 1704067200000,
    "expiresIn": 900
  }
}
```

### GET /api/files/download?s3Key=...
Generate presigned URL for downloading a file

**Parameters:**
- `s3Key` (required): S3 object key

**Response:**
```json
{
  "success": true,
  "data": {
    "downloadUrl": "https://your-bucket-name.s3.us-east-2.amazonaws.com/...",
    "s3Key": "uploads/550e8400-e29b-41d4-a716-446655440000.pdf",
    "expires": 1704067200000,
    "expiresIn": 900
  }
}
```

---

## 🔍 Monitoring & Metrics

### CloudWatch Metrics
- **S3 Bucket Size:** Daily snapshot
- **Object Count:** Daily snapshot
- **Request Metrics:** PUT/GET requests per hour
- **Error Rate:** 4xx/5xx responses

### CloudTrail Logging
All S3 API calls logged:
- Who: IAM user/role
- What: Action (PutObject, GetObject, etc.)
- When: Timestamp
- Where: Source IP
- Status: Success/failure with error code

### Custom Dashboards
```bash
# View S3 metrics
aws cloudwatch get-metric-statistics \
  --namespace AWS/S3 \
  --metric-name BucketSizeBytes \
  --dimensions Name=BucketName,Value=your-bucket-name \
  --start-time 2024-01-01T00:00:00Z \
  --end-time 2024-01-02T00:00:00Z \
  --period 86400 \
  --statistics Average
```

---

## 🧹 Cleanup & Deletion

### Remove Temporary Resources
```bash
# Delete presigned URLs (auto-expires in 15 min)
# No manual cleanup needed

# Empty bucket before deletion
aws s3 rm s3://your-bucket-name --recursive

# Delete bucket
aws s3api delete-bucket --bucket your-bucket-name --region us-east-2

# Delete IAM roles
.\delete-iam-roles.ps1 -Environment prod

# Delete KMS key (scheduled for 30-day deletion)
aws kms schedule-key-deletion --key-id alias/your-bucket-name-storage-key --pending-window-in-days 30
```

---

## 📖 Additional Resources

- [AWS S3 Best Practices](https://docs.aws.amazon.com/AmazonS3/latest/userguide/BestPractices.html)
- [KMS Key Rotation](https://docs.aws.amazon.com/kms/latest/developerguide/rotate-keys.html)
- [S3 Lifecycle Policies](https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lifecycle-mgmt.html)
- [IAM Best Practices](https://docs.aws.amazon.com/IAM/latest/userguide/best-practices.html)
- [AWS SDK v3 S3 Documentation](https://docs.aws.amazon.com/AWSJavaScriptSDK/v3/latest/client/s3/)

---

## 📄 License

MIT License - See LICENSE file for details

---

## 👥 Support

For setup assistance or questions:
1. Check `AWS_SETUP.md` for detailed configuration steps
2. Review PowerShell scripts in root directory
3. Consult `SETUP_GUIDE_PRISMA.md` for database integration
4. See `ARCHITECTURE.md` for system design details

---

**Last Updated:** March 2025
**Version:** 1.0.0
**Status:** Production Ready
