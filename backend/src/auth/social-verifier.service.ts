import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SocialProvider } from '@prisma/client';
import { OAuth2Client } from 'google-auth-library';
import { createRemoteJWKSet, jwtVerify } from 'jose';

export interface VerifiedSocialProfile {
  provider: SocialProvider;
  providerUserId: string;
  email?: string;
  nickname: string;
  avatarUrl?: string;
}

@Injectable()
export class SocialVerifierService {
  private readonly googleClient: OAuth2Client;
  private readonly appleJwks = createRemoteJWKSet(
    new URL('https://appleid.apple.com/auth/keys'),
  );

  constructor(private readonly config: ConfigService) {
    this.googleClient = new OAuth2Client(
      this.config.get<string>('GOOGLE_CLIENT_ID'),
    );
  }

  async verifyGoogle(idToken: string): Promise<VerifiedSocialProfile> {
    const clientId = this.config.get<string>('GOOGLE_CLIENT_ID');
    try {
      const ticket = await this.googleClient.verifyIdToken({
        idToken,
        audience: clientId || undefined,
      });
      const payload = ticket.getPayload();
      if (!payload?.sub) {
        throw new UnauthorizedException('Invalid Google ID token');
      }
      return {
        provider: SocialProvider.GOOGLE,
        providerUserId: payload.sub,
        email: payload.email,
        nickname: payload.name || payload.email?.split('@')[0] || '여행자',
        avatarUrl: payload.picture,
      };
    } catch {
      throw new UnauthorizedException('Google token verification failed');
    }
  }

  async verifyKakao(accessToken: string): Promise<VerifiedSocialProfile> {
    try {
      const response = await fetch('https://kapi.kakao.com/v2/user/me', {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      if (!response.ok) {
        throw new UnauthorizedException('Invalid Kakao access token');
      }
      const data = (await response.json()) as {
        id?: number;
        kakao_account?: {
          email?: string;
          profile?: {
            nickname?: string;
            profile_image_url?: string;
          };
        };
      };
      if (!data.id) {
        throw new UnauthorizedException('Invalid Kakao profile payload');
      }
      const profile = data.kakao_account?.profile;
      return {
        provider: SocialProvider.KAKAO,
        providerUserId: String(data.id),
        email: data.kakao_account?.email,
        nickname: profile?.nickname || `카카오_${data.id}`,
        avatarUrl: profile?.profile_image_url,
      };
    } catch (err) {
      if (err instanceof UnauthorizedException) throw err;
      throw new UnauthorizedException('Kakao token verification failed');
    }
  }

  async verifyApple(identityToken: string): Promise<VerifiedSocialProfile> {
    const audience = this.config.get<string>('APPLE_CLIENT_ID');
    try {
      const { payload } = await jwtVerify(identityToken, this.appleJwks, {
        issuer: 'https://appleid.apple.com',
        ...(audience ? { audience } : {}),
      });
      if (!payload.sub) {
        throw new UnauthorizedException('Invalid Apple identity token');
      }
      const email = typeof payload.email === 'string' ? payload.email : undefined;
      return {
        provider: SocialProvider.APPLE,
        providerUserId: payload.sub,
        email,
        nickname: email?.split('@')[0] || 'Apple 여행자',
      };
    } catch {
      throw new UnauthorizedException('Apple token verification failed');
    }
  }
}
