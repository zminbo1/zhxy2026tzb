-- AlterTable
ALTER TABLE "File" ADD COLUMN     "durationSec" INTEGER,
ADD COLUMN     "secResult" TEXT;

-- AlterTable
ALTER TABLE "Material" ADD COLUMN     "secFlag" TEXT NOT NULL DEFAULT 'none',
ADD COLUMN     "submitChannel" TEXT NOT NULL DEFAULT 'web',
ADD COLUMN     "villageReviewSkipped" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "wxState" TEXT;

-- AlterTable
ALTER TABLE "Objection" ADD COLUMN     "audioFileId" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "tokenVersion" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "WechatIdentity" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "appId" TEXT NOT NULL,
    "openid" TEXT NOT NULL,
    "unionid" TEXT,
    "boundAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WechatIdentity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefreshToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "client" TEXT NOT NULL DEFAULT 'miniprogram',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoginTicket" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoginTicket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubscriptionQuota" (
    "userId" TEXT NOT NULL,
    "templateKey" TEXT NOT NULL,
    "remaining" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SubscriptionQuota_pkey" PRIMARY KEY ("userId","templateKey")
);

-- CreateTable
CREATE TABLE "WxMessageLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "templateKey" TEXT NOT NULL,
    "notificationId" TEXT,
    "status" TEXT NOT NULL,
    "errCode" INTEGER,
    "errMsg" TEXT,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WxMessageLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContentCheck" (
    "id" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "traceId" TEXT,
    "result" TEXT NOT NULL,
    "label" TEXT,
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContentCheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WxaCode" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "fileKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WxaCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KvCache" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KvCache_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "WechatIdentity_appId_openid_key" ON "WechatIdentity"("appId", "openid");

-- CreateIndex
CREATE UNIQUE INDEX "WechatIdentity_appId_userId_key" ON "WechatIdentity"("appId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "RefreshToken_tokenHash_key" ON "RefreshToken"("tokenHash");

-- CreateIndex
CREATE INDEX "RefreshToken_userId_idx" ON "RefreshToken"("userId");

-- CreateIndex
CREATE INDEX "WxMessageLog_userId_sentAt_idx" ON "WxMessageLog"("userId", "sentAt");

-- CreateIndex
CREATE INDEX "ContentCheck_traceId_idx" ON "ContentCheck"("traceId");

-- CreateIndex
CREATE INDEX "ContentCheck_targetType_targetId_idx" ON "ContentCheck"("targetType", "targetId");

-- CreateIndex
CREATE UNIQUE INDEX "WxaCode_type_key_key" ON "WxaCode"("type", "key");

-- CreateIndex
CREATE INDEX "Notification_wxState_idx" ON "Notification"("wxState");
