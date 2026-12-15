/*
  Warnings:

  - A unique constraint covering the columns `[secondaryEmail]` on the table `User` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "User" ADD COLUMN     "hasPassword" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "secondaryEmail" VARCHAR(254);

-- CreateTable
CREATE TABLE "UserExternalLogin" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "provider" VARCHAR(32) NOT NULL,
    "providerUserId" VARCHAR(255) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT true,
    "linkedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastLoginAt" TIMESTAMPTZ,

    CONSTRAINT "UserExternalLogin_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UserExternalLogin_userId_idx" ON "UserExternalLogin"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "UserExternalLogin_userId_provider_key" ON "UserExternalLogin"("userId", "provider");

-- CreateIndex
CREATE UNIQUE INDEX "UserExternalLogin_provider_providerUserId_key" ON "UserExternalLogin"("provider", "providerUserId");

-- CreateIndex
CREATE UNIQUE INDEX "User_secondaryEmail_key" ON "User"("secondaryEmail");

-- AddForeignKey
ALTER TABLE "UserExternalLogin" ADD CONSTRAINT "UserExternalLogin_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
