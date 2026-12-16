import { createRemoteJWKSet, jwtVerify } from 'jose';
import { env } from '../config/env.js';
import { ApiError } from '../middleware/errorHandler.js';

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
  )
);

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
}

export function isFirebaseGoogleEnabled(): boolean {
  const { apiKey, authDomain, projectId, appId } = env.firebase;
  return Boolean(apiKey && authDomain && projectId && appId);
}

/**
 * Cryptographically verifies a Firebase Auth ID Token using Google's official
 * Firebase SecureToken JWKS public keys (RS256) against FIREBASE_PROJECT_ID.
 */
export async function verifyFirebaseIdToken(
  idToken: string
): Promise<VerifiedFirebaseUser> {
  const { projectId } = env.firebase;
  if (!projectId) {
    throw new ApiError(
      503,
      'GOOGLE_AUTH_NOT_CONFIGURED',
      'Firebase Google OAuth is not configured on this server.'
    );
  }

  try {
    const { payload } = await jwtVerify(idToken, FIREBASE_JWKS, {
      algorithms: ['RS256'],
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    });

    const uid = typeof payload.sub === 'string' ? payload.sub.trim() : '';
    const rawEmail = typeof payload.email === 'string' ? payload.email.trim() : '';
    const emailVerified = payload.email_verified !== false;

    if (!uid || !rawEmail) {
      throw new ApiError(
        401,
        'INVALID_GOOGLE_TOKEN',
        'Google account did not provide a valid email address.'
      );
    }

    if (!emailVerified) {
      throw new ApiError(
        403,
        'EMAIL_NOT_VERIFIED',
        'Please use a verified Google email address.'
      );
    }

    const email = rawEmail.toLowerCase();
    const rawName = typeof payload.name === 'string' ? payload.name.trim() : '';
    const fullName = rawName || email.split('@')[0] || 'JCI Member';
    const avatarUrl =
      typeof payload.picture === 'string' && payload.picture.trim()
        ? payload.picture.trim()
        : null;

    return { uid, email, fullName, avatarUrl };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(
      401,
      'INVALID_FIREBASE_TOKEN',
      'Invalid or expired Google sign-in token. Please try again.'
    );
  }
}
