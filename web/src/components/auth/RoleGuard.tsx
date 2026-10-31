'use client';

import React, { useState, useEffect } from 'react';

export type UserRole = 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'AGENT' | 'VIEWER' | string;

export interface RoleGuardProps {
  /**
   * Array of roles allowed to view or activate the child components.
   * e.g. ['TENANT_ADMIN', 'SUPER_ADMIN']
   */
  allowed: UserRole[];
  /**
   * Explicit user role override from caller or auth context.
   */
  userRole?: UserRole;
  /**
   * Optional fallback node to render when role is not allowed.
   */
  fallback?: React.ReactNode;
  /**
   * Behavior when unauthorized: 'hide' removes children from DOM, 'disable' dims and prevents interaction.
   * Defaults to 'hide'.
   */
  behavior?: 'hide' | 'disable';
  /**
   * Child elements to render when authorized.
   */
  children: React.ReactNode;
}

/**
 * Utility to retrieve current user role from localStorage, cached JWT token, or demo fallback.
 */
export function getStoredUserRole(): string | null {
  if (typeof window === 'undefined') return null;
  const stored = localStorage.getItem('tharo_user_role');
  if (stored) return stored;

  const token = localStorage.getItem('tharo_jwt_token');
  if (token) {
    try {
      const parts = token.split('.');
      if (parts.length === 3) {
        const base64Url = parts[1];
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        const jsonPayload = decodeURIComponent(
          atob(base64)
            .split('')
            .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
            .join('')
        );
        const payload = JSON.parse(jsonPayload);
        if (payload?.role) {
          localStorage.setItem('tharo_user_role', payload.role);
          return payload.role;
        }
      }
    } catch {
      // safe fallback on parse error
    }
  }

  return null;
}

/**
 * Utility to set stored user role.
 */
export function setStoredUserRole(role: string): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem('tharo_user_role', role);
  }
}

/**
 * RoleGuard: Declarative RBAC frontend component.
 * Conditionally gates actions, buttons, and views based on the active user role.
 */
export const RoleGuard: React.FC<RoleGuardProps> = ({
  allowed,
  userRole: propRole,
  fallback = null,
  behavior = 'hide',
  children
}) => {
  const [currentRole, setCurrentRole] = useState<string | null>(propRole || null);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    if (!propRole) {
      const detected = getStoredUserRole();
      setCurrentRole(detected);
    } else {
      setCurrentRole(propRole);
    }

    const handleStorageChange = () => {
      if (!propRole) {
        setCurrentRole(getStoredUserRole());
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [propRole]);

  // SSR hydration safety: if role is passed via props, evaluate immediately;
  // otherwise wait for mount to inspect client storage
  const effectiveRole = propRole || (isMounted ? currentRole : null);

  if (!effectiveRole) {
    if (behavior === 'disable') {
      return (
        <div 
          className="opacity-50 pointer-events-none cursor-not-allowed select-none inline-flex items-center" 
          title="Authentication required"
          aria-disabled="true"
        >
          {children}
        </div>
      );
    }
    return <>{fallback}</>;
  }

  const hasAccess = allowed.includes(effectiveRole);

  if (hasAccess) {
    return <>{children}</>;
  }

  if (behavior === 'disable') {
    return (
      <div 
        className="opacity-50 pointer-events-none cursor-not-allowed select-none inline-flex items-center" 
        title="Admin permissions required"
        aria-disabled="true"
      >
        {children}
      </div>
    );
  }

  return <>{fallback}</>;
};

export default RoleGuard;
