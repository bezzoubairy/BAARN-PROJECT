

import { NextRequest, NextResponse } from 'next/server';
import { jwtDecode } from 'jwt-decode';

/*** Interface for decoded JWT token */
interface DecodedToken {
  sub: string;
  aud: string;
  iat: number;
  exp: number;
  email?: string;
  [key: string]: any;
}

/*** Interface for authenticated user*/
interface AuthenticatedUser {
  id: string;
  email?: string;
}


export function extractTokenFromHeader(request: NextRequest): string | null {
  const authHeader = request.headers.get('authorization');
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  
  return authHeader.substring(7); // Remove "Bearer " prefix
}

export function verifyToken(token: string): AuthenticatedUser | null {
  try {
    const decoded = jwtDecode<DecodedToken>(token);
    
    // Check if token is expired
    const now = Math.floor(Date.now() / 1000);
    if (decoded.exp && decoded.exp < now) {
      console.error('[Auth] Token expired');
      return null;
    }
    
 
    if (!decoded.sub) {
      console.error('[Auth] No user ID in token');
      return null;
    }
    
    return {
      id: decoded.sub,
      email: decoded.email,
    };
  } catch (error) {
    console.error('[Auth] Token verification failed:', error);
    return null;
  }
}


export function authenticateRequest(request: NextRequest): AuthenticatedUser | null {
  const token = extractTokenFromHeader(request);
  
  if (!token) {
    console.error('[Auth] No token in Authorization header');
    return null;
  }
  
  const user = verifyToken(token);
  
  if (!user) {
    console.error('[Auth] Token verification failed');
    return null;
  }
  
  return user;
}


export function createAuthErrorResponse(
  message: string,
  status: number = 401
): NextResponse {
  return NextResponse.json(
    { error: message },
    { status }
  );
}


export function createSuccessResponse<T>(
  data: T,
  status: number = 200
): NextResponse {
  return NextResponse.json(data, { status });
}


export function isAdmin(user: AuthenticatedUser, token: string): boolean {
  try {
    const decoded = jwtDecode<DecodedToken>(token);
    return decoded.role === 'admin' || decoded.is_admin === true;
  } catch (error) {
    return false;
  }
}


export function verifyResourceOwnership(
  userId: string,
  resourceOwnerId: string
): boolean {
  return userId === resourceOwnerId;
}


export function authenticateRequestWithToken(
  request: NextRequest
): { user: AuthenticatedUser; token: string } | null {
  const token = extractTokenFromHeader(request);
  
  if (!token) {
    return null;
  }
  
  const user = verifyToken(token);
  
  if (!user) {
    return null;
  }
  
  return { user, token };
}
