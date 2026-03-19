# Deployment Guide

Complete step-by-step guide to deploy the AWS S3 File Management System to production.

## Table of Contents
1. [Prerequisites](#prerequisites)
2. [AWS Infrastructure Setup](#aws-infrastructure-setup)
3. [Application Configuration](#application-configuration)
4. [Database Setup](#database-setup)
5. [Deployment Environments](#deployment-environments)
6. [Health Checks](#health-checks)
7. [Rollback Procedures](#rollback-procedures)

---

## Prerequisites

### Required Software
- **AWS CLI v2** (latest version)
- **PowerShell 7+** (for Windows automation scripts)
- **Node.js 18+** and npm/pnpm
- **Git** for version control
- **Docker** (optional, for containerized deployment)
- **AWS Account** with administrator permissions

### AWS Permissions Required
- EC2 (for instance deployment)
- S3 (for bucket creation and management)
- IAM (for role and policy creation)
- KMS (for key creation and management)
- RDS (for PostgreSQL database)
- CloudWatch (for monitoring)
- CloudTrail (for audit logging)

### AWS Account Setup
```bash
# Configure AWS CLI with your credentials
aws configure

# Verify configuration
aws sts get-caller-identity

# Expected output:
# {
#     "UserId": "AIDAI...",
#     "Account": "YOUR_ACCOUNT_ID",
#     "Arn": "arn:aws:iam::YOUR_ACCOUNT_ID:user/your-name"
# }
```

---

## AWS Infrastructure Setup

### Step 1: Create S3 Bucket

#### Using AWS Console (Recommended for first-time)
1. Go to AWS S3 Console
2. Click "Create bucket"
3. **Bucket Name:** `your-bucket-name`
4. **Region:** `us-east-2`
5. **Versioning:** Enable
6. **Block Public Access:** Keep enabled (all options)
7. **Server-side encryption:** KMS (configure after creating KMS key)
8. Create bucket

#### Using AWS CLI
```bash
# Create bucket
aws s3api create-bucket \
  --bucket your-bucket-name \
  --region us-east-2 \
  --create-bucket-configuration LocationConstraint=us-east-2

# Enable versioning
aws s3api put-bucket-versioning \
  --bucket your-bucket-name \
  --versioning-configuration Status=Enabled

# Block public access
aws s3api put-public-access-block \
  --bucket your-bucket-name \
  --public-access-block-configuration \
  "BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true"

# Enable logging (to your-bucket-name-logs bucket)
aws s3api put-bucket-logging \
  --bucket your-bucket-name \
  --bucket-logging-status \
  file://logging-config.json
```

**logging-config.json:**
```json
{
  "LoggingEnabled": {
    "TargetBucket": "your-bucket-name-logs",
    "TargetPrefix": "s3-access-logs/"
  }
}
```

### Step 2: Create KMS Customer-Managed Key

#### Using AWS Console
1. Go to KMS Console
2. Click "Create key"
3. **Key Type:** Symmetric
4. **Key Usage:** Encrypt and decrypt
5. **Alias:** `your-bucket-name-storage-key`
6. **Key Policy:** Add permissions for S3 and IAM roles

#### Using AWS CLI
```bash
# Create key
KEY_ID=$(aws kms create-key \
  --description "Encryption key for your-bucket-name S3 storage" \
  --key-usage ENCRYPT_DECRYPT \
  --region us-east-2 \
  --query 'KeyMetadata.KeyId' \
  --output text)

echo "Created KMS Key: $KEY_ID"

# Create alias
aws kms create-alias \
  --alias-name alias/your-bucket-name-storage-key \
  --target-key-id $KEY_ID \
  --region us-east-2

# Enable automatic key rotation
aws kms enable-key-rotation \
  --key-id $KEY_ID \
  --region us-east-2

# Verify key
aws kms describe-key \
  --key-id alias/your-bucket-name-storage-key \
  --region us-east-2
```

### Step 3: Configure KMS Key Policy

**Update Key Policy** to allow S3 and Lambda access:

```bash
# Get current key policy
aws kms get-key-policy \
  --key-id alias/your-bucket-name-storage-key \
  --policy-name default \
  --region us-east-2 \
  > key-policy.json

# Edit key-policy.json (add statements below)

# Put updated policy
aws kms put-key-policy \
  --key-id alias/your-bucket-name-storage-key \
  --policy-name default \
  --policy file://key-policy.json \
  --region us-east-2
```

**Add these statements to the key policy:**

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
},
{
  "Sid": "Allow IAM roles to use the key",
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

### Step 4: Enable S3 Encryption

```bash
# Create encryption config
cat > s3-encryption.json << 'EOF'
{
  "Rules": [
    {
      "ApplyServerSideEncryptionByDefault": {
        "SSEAlgorithm": "aws:kms",
        "KMSMasterKeyID": "arn:aws:kms:us-east-2:ACCOUNT_ID:alias/your-bucket-name-storage-key"
      },
      "BucketKeyEnabled": true
    }
  ]
}
EOF

# Apply encryption
aws s3api put-bucket-encryption \
  --bucket your-bucket-name \
  --server-side-encryption-configuration file://s3-encryption.json

# Verify
aws s3api get-bucket-encryption \
  --bucket your-bucket-name
```

### Step 5: Configure S3 Lifecycle Policy

```bash
# Create lifecycle policy
cat > s3-lifecycle.json << 'EOF'
{
  "Rules": [
    {
      "Id": "archive-old-files",
      "Status": "Enabled",
      "Filter": {
        "Prefix": "org-"
      },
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
EOF

# Apply lifecycle
aws s3api put-bucket-lifecycle-configuration \
  --bucket your-bucket-name \
  --lifecycle-configuration file://s3-lifecycle.json

# Verify
aws s3api get-bucket-lifecycle-configuration \
  --bucket your-bucket-name
```

### Step 6: Create IAM Roles

From the project root directory:

```bash
# Run the PowerShell script (Windows)
.\setup-iam-roles.ps1 -Environment prod -Region us-east-2

# Or use AWS CLI (cross-platform)
bash setup-iam-roles.sh prod us-east-2
```

**What the script creates:**

1. **your-bucket-name-api-s3-prod** - For API server/EC2
2. **your-bucket-name-backup-s3-prod** - For Lambda backup jobs
3. **your-bucket-name-monitoring-s3-prod** - For CloudWatch metrics

### Step 7: Enable CloudTrail Logging

```bash
# Create S3 bucket for CloudTrail logs
aws s3api create-bucket \
  --bucket your-bucket-name-cloudtrail-logs \
  --region us-east-2

# Create CloudTrail
aws cloudtrail create-trail \
  --name your-bucket-name-s3-audit \
  --s3-bucket-name your-bucket-name-cloudtrail-logs \
  --region us-east-2 \
  --is-multi-region-trail

# Start logging
TRAIL_NAME=$(aws cloudtrail describe-trails \
  --region us-east-2 \
  --query 'trailList[0].Name' \
  --output text)

aws cloudtrail start-logging \
  --trail-name $TRAIL_NAME \
  --region us-east-2

# Enable S3 data events
aws cloudtrail put-event-selectors \
  --trail-name your-bucket-name-s3-audit \
  --event-selectors '[
    {
      "ReadWriteType": "All",
      "IncludeManagementEvents": true
    },
    {
      "ReadWriteType": "All",
      "DataResources": [{
        "Type": "AWS::S3::Object",
        "Values": ["arn:aws:s3:::your-bucket-name/*"]
      }]
    }
  ]'
```

---

## Application Configuration

### Step 1: Clone and Setup

```bash
# Clone repository
git clone https://github.com/your-org/SetupIam.git
cd SetupIam/project

# Install dependencies
pnpm install
# or
npm install
```

### Step 2: Create Environment File

```bash
# Copy template
cp .env.example .env.production

# Edit with actual values
nano .env.production
```

**Required variables:**

```env
# AWS Configuration
AWS_REGION=us-east-2
AWS_ACCESS_KEY_ID=YOUR_ACCESS_KEY
AWS_SECRET_ACCESS_KEY=YOUR_SECRET_KEY

# S3 Bucket
NEXT_PUBLIC_S3_BUCKET_NAME=your-bucket-name
NEXT_PUBLIC_S3_REGION=us-east-2

# API Configuration
NEXT_PUBLIC_API_URL=https://api.yourdomain.com
NEXT_PUBLIC_APP_URL=https://app.yourdomain.com

# Security
PRESIGNED_URL_TTL=900
MAX_URLS_PER_HOUR=100
MAX_CONCURRENT_URLS=5

# Database (if using audit logging)
DATABASE_URL="postgresql://user:password@db.yourdomain.com:5432/your-bucket-name"

# Optional: Authentication
NEXTAUTH_URL=https://app.yourdomain.com
NEXTAUTH_SECRET=$(openssl rand -base64 32)
```

### Step 3: Verify Configuration

```bash
# Test AWS SDK connection
node -e "
const { S3Client, ListBucketsCommand } = require('@aws-sdk/client-s3');
const client = new S3Client({ region: 'us-east-2' });
client.send(new ListBucketsCommand({}))
  .then(data => console.log('✓ AWS S3 connected:', data.Buckets.length, 'buckets'))
  .catch(err => console.error('✗ Error:', err.message));
"

# Test KMS access
node -e "
const { KMSClient, DescribeKeyCommand } = require('@aws-sdk/client-kms');
const client = new KMSClient({ region: 'us-east-2' });
client.send(new DescribeKeyCommand({ KeyId: 'alias/your-bucket-name-storage-key' }))
  .then(data => console.log('✓ KMS accessible:', data.KeyMetadata.KeyId))
  .catch(err => console.error('✗ Error:', err.message));
"
```

---

## Database Setup

### Step 1: Create PostgreSQL Database (Optional)

```bash
# Using AWS RDS (Recommended)
aws rds create-db-instance \
  --db-instance-identifier your-bucket-name-postgres-prod \
  --db-instance-class db.t3.small \
  --engine postgres \
  --engine-version 15.3 \
  --master-username postgres \
  --master-user-password $(openssl rand -base64 32) \
  --allocated-storage 100 \
  --vpc-security-group-ids sg-xxxxxxxx \
  --publicly-accessible false \
  --storage-encrypted \
  --kms-key-id alias/your-bucket-name-storage-key

# Get connection endpoint
aws rds describe-db-instances \
  --db-instance-identifier your-bucket-name-postgres-prod \
  --query 'DBInstances[0].Endpoint'
```

### Step 2: Run Migrations

```bash
# With Prisma
export DATABASE_URL="postgresql://user:password@host:5432/your-bucket-name"

# Generate Prisma client
npx prisma generate

# Run migrations
npx prisma migrate deploy

# Seed (optional)
npx prisma db seed
```

---

## Deployment Environments

### Development (Local)

```bash
# Start development server
npm run dev

# Available at: http://localhost:3000
# Auto-reloads on file changes
```

### Staging (Pre-Production Testing)

```bash
# Build for staging
npm run build

# Set staging environment
export NODE_ENV=staging
export AWS_REGION=us-east-2
export NEXT_PUBLIC_S3_BUCKET_NAME=your-bucket-name-files-staging

# Start server
npm run start

# Available at: https://staging.yourdomain.com
```

### Production (Live Environment)

```bash
# Build for production
npm run build

# Optimize and analyze bundle
npm run build -- --analyze

# Start server with PM2 (recommended)
npm install -g pm2

pm2 start .next/server/standalone/server.js \
  --name "your-bucket-name-api" \
  --env production \
  --instances max \
  --exec-mode cluster

# Monitor
pm2 monit
pm2 logs your-bucket-name-api

# Start on reboot
pm2 startup
pm2 save
```

### Docker Deployment

**Dockerfile:**

```dockerfile
FROM node:18-alpine

WORKDIR /app

# Copy dependency files
COPY package.json pnpm-lock.yaml ./

# Install dependencies
RUN npm install -g pnpm && pnpm install --prod

# Copy application
COPY .next .next
COPY public public
COPY package.json ./

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/health', (r) => {if (r.statusCode !== 200) throw new Error(r.statusCode)})"

# Start server
CMD ["npm", "start"]
```

**Build and run:**

```bash
# Build image
docker build -t your-bucket-name-api:latest .

# Run container
docker run -d \
  --name your-bucket-name-api \
  -p 3000:3000 \
  -e AWS_REGION=us-east-2 \
  -e AWS_ACCESS_KEY_ID=$AWS_ACCESS_KEY_ID \
  -e AWS_SECRET_ACCESS_KEY=$AWS_SECRET_ACCESS_KEY \
  -e DATABASE_URL=$DATABASE_URL \
  --restart unless-stopped \
  your-bucket-name-api:latest

# Push to ECR
aws ecr get-login-password --region us-east-2 | docker login --username AWS --password-stdin YOUR_ACCOUNT_ID.dkr.ecr.us-east-2.amazonaws.com

docker tag your-bucket-name-api:latest YOUR_ACCOUNT_ID.dkr.ecr.us-east-2.amazonaws.com/your-bucket-name-api:latest

docker push YOUR_ACCOUNT_ID.dkr.ecr.us-east-2.amazonaws.com/your-bucket-name-api:latest
```

---

## Health Checks

### Application Health

```bash
# Basic health check
curl -i http://localhost:3000/health

# Expected response:
# HTTP/1.1 200 OK
# Content-Type: application/json
# {"status": "ok"}
```

### AWS Service Health

```bash
# Check S3 connectivity
npm run health-check -- --service s3

# Check KMS connectivity
npm run health-check -- --service kms

# Check database connectivity
npm run health-check -- --service database

# Check all services
npm run health-check -- --all
```

### CloudWatch Monitoring

```bash
# View S3 metrics
aws cloudwatch get-metric-statistics \
  --namespace AWS/S3 \
  --metric-name BucketSizeBytes \
  --dimensions Name=BucketName,Value=your-bucket-name \
  --start-time $(date -u -d '1 hour ago' +%Y-%m-%dT%H:%M:%S) \
  --end-time $(date -u +%Y-%m-%dT%H:%M:%S) \
  --period 3600 \
  --statistics Average

# Create custom dashboard
aws cloudwatch put-dashboard \
  --dashboard-name your-bucket-name-s3-dashboard \
  --dashboard-body file://dashboard-config.json
```

**dashboard-config.json:**

```json
{
  "widgets": [
    {
      "type": "metric",
      "properties": {
        "metrics": [
          ["AWS/S3", "BucketSizeBytes", {"stat": "Average"}],
          [".", "NumberOfObjects", {"stat": "Average"}],
          ["AWS/KMS", "UserErrorCount", {"stat": "Sum"}],
          ["AWS/Lambda", "Duration", {"stat": "Average"}],
          ["AWS/Lambda", "Errors", {"stat": "Sum"}]
        ],
        "period": 300,
        "stat": "Average",
        "region": "us-east-2",
        "title": "your-bucket-name S3 System Health"
      }
    }
  ]
}
```

---

## Rollback Procedures

### Application Rollback

```bash
# If deployment fails, rollback to previous version
git revert HEAD

# Rebuild and restart
npm run build
pm2 restart your-bucket-name-api

# OR: Switch to previous Docker image
docker run -d \
  --name your-bucket-name-api-rollback \
  -p 3000:3000 \
  your-bucket-name-api:v1.0.0
```

### Database Rollback

```bash
# Revert last migration
npx prisma migrate resolve --rolled-back <migration-name>

# Restore from backup
pg_restore -U postgres -d your-bucket-name \
  < your-bucket-name-backup-2024-03-19.sql

# Check migration status
npx prisma migrate status
```

### S3 Data Recovery

```bash
# List previous versions
aws s3api list-object-versions \
  --bucket your-bucket-name \
  --prefix org-123/workspace-456/files/

# Restore specific version
aws s3api copy-object \
  --copy-source your-bucket-name/org-123/workspace-456/files/file.pdf?versionId=abc123 \
  --bucket your-bucket-name \
  --key org-123/workspace-456/files/file.pdf

# Restore entire bucket from Glacier
aws s3api restore-object \
  --bucket your-bucket-name \
  --key org-123/workspace-456/files/archive.tar.gz \
  --restore-request Days=5,GlacierJobParameters={Tier=Expedited}
```

---

## Post-Deployment Checklist

- [ ] AWS Infrastructure created and verified
- [ ] S3 bucket configured with encryption, versioning, lifecycle
- [ ] KMS key created and key policy updated
- [ ] IAM roles created and tested
- [ ] CloudTrail enabled and logging
- [ ] Application deployed to production
- [ ] Environment variables configured
- [ ] Database migrations applied
- [ ] Health checks passing
- [ ] Monitoring dashboards created
- [ ] Alarms configured
- [ ] Backup procedures tested
- [ ] Documentation updated
- [ ] Team trained on operations

---

**Version:** 1.0
**Last Updated:** March 2025
**Status:** Production Ready
