ALTER TABLE public."User"
  ALTER COLUMN "passwordHash" DROP NOT NULL;

CREATE TABLE public."OAuthAccount" (
  "id" varchar(191) NOT NULL,
  "provider" varchar(191) NOT NULL,
  "providerAccountId" varchar(191) NOT NULL,
  "userId" varchar(191) NOT NULL,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT "OAuthAccount_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OAuthAccount_provider_providerAccountId_key" UNIQUE ("provider", "providerAccountId"),
  CONSTRAINT "OAuthAccount_provider_userId_key" UNIQUE ("provider", "userId"),
  CONSTRAINT "OAuthAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "OAuthAccount_userId_idx" ON public."OAuthAccount"("userId");

ALTER TABLE public."OAuthAccount" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."OAuthAccount" FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."OAuthAccount" FROM PUBLIC, anon, authenticated;
CREATE POLICY "deny_api_role_access" ON public."OAuthAccount"
  FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
