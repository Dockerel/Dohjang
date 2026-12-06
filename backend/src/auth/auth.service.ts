import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { SocialProvider, User } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import {
  SocialVerifierService,
  VerifiedSocialProfile,
} from './social-verifier.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly socialVerifier: SocialVerifierService,
  ) {}

  async loginWithGoogle(token: string, nicknameOverride?: string) {
    const profile = await this.socialVerifier.verifyGoogle(token);
    return this.upsertAndIssueTokens(profile, nicknameOverride);
  }

  async loginWithKakao(token: string, nicknameOverride?: string) {
    const profile = await this.socialVerifier.verifyKakao(token);
    return this.upsertAndIssueTokens(profile, nicknameOverride);
  }

  async loginWithApple(token: string, nicknameOverride?: string) {
    const profile = await this.socialVerifier.verifyApple(token);
    return this.upsertAndIssueTokens(profile, nicknameOverride);
  }

  async devLogin(identifier: string, nickname?: string) {
    const isProduction =
      this.config.get<string>('NODE_ENV') === 'production';
    const allowDevLogin =
      this.config.get<string>('ALLOW_DEV_LOGIN', 'false') === 'true';

    if (isProduction || !allowDevLogin) {
      throw new ForbiddenException('Dev login is disabled');
    }

    const profile: VerifiedSocialProfile = {
      provider: SocialProvider.DEV,
      providerUserId: identifier,
      email: `${identifier}@dev.dohjang.local`,
      nickname: nickname || identifier,
    };
    return this.upsertAndIssueTokens(profile, nickname);
  }

  async refresh(refreshToken: string) {
    const tokenHash = this.hashToken(refreshToken);
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (
      !existing ||
      existing.revokedAt !== null ||
      existing.expiresAt < new Date()
    ) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    await this.prisma.refreshToken.update({
      where: { id: existing.id },
      data: { revokedAt: new Date() },
    });

    return this.issueTokens(existing.user);
  }

  async logout(refreshToken: string) {
    const tokenHash = this.hashToken(refreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { success: true };
  }

  private async upsertAndIssueTokens(
    profile: VerifiedSocialProfile,
    nicknameOverride?: string,
  ) {
    const existingAccount = await this.prisma.socialAccount.findUnique({
      where: {
        provider_providerUserId: {
          provider: profile.provider,
          providerUserId: profile.providerUserId,
        },
      },
      include: { user: true },
    });

    let user: User;
    if (existingAccount) {
      user = existingAccount.user;
    } else {
      user = await this.prisma.user.create({
        data: {
          nickname: (nicknameOverride || profile.nickname).slice(0, 60),
          avatarUrl: profile.avatarUrl,
          socialAccounts: {
            create: {
              provider: profile.provider,
              providerUserId: profile.providerUserId,
              email: profile.email,
            },
          },
        },
      });
    }

    return this.issueTokens(user);
  }

  private async issueTokens(user: User) {
    const payload = { sub: user.id, nickname: user.nickname };
    const accessToken = await this.jwtService.signAsync(payload, {
      secret: this.config.get<string>(
        'JWT_ACCESS_SECRET',
        'dev-access-secret-minimum-32-chars',
      ),
      expiresIn: this.config.get<string>('JWT_ACCESS_EXPIRES_IN', '15m'),
    });

    const rawRefreshToken = randomBytes(48).toString('base64url');
    const tokenHash = this.hashToken(rawRefreshToken);
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      user: {
        id: user.id,
        nickname: user.nickname,
        avatarUrl: user.avatarUrl,
      },
    };
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
