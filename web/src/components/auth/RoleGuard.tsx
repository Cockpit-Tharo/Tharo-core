'use client';

import React, { useEffect, useSyncExternalStore } from 'react';
import { fetchVerifiedUserRole, getVerifiedUserRole, setVerifiedUserRole } from '@/lib/api';

export type UserRole = 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'MANAGER' | 'AGENT' | 'VIEWER' | string;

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
 * Utility to retrieve the server-verified user role (defaults to least-privilege VIEWER).
 * Never trusts mutable localStorage['tharo_user_role'].
 */
export function getStoredUserRole(): string | null {
  if (typeof window === 'undefined') return 'VIEWER';
  return getVerifiedUserRole();
}

/**
 * Utility to update the in-memory session user role.
 */
export function setStoredUserRole(role: string): void {
  if (typeof window !== 'undefined') {
    setVerifiedUserRole(role, false);
  }
}

const subscribeVerifiedRole = (callback: () => void) => {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('tharo:role_verified', callback);
  window.addEventListener('tharo:auth_changed', callback);
  return () => {
    window.removeEventListener('tharo:role_verified', callback);
    window.removeEventListener('tharo:auth_changed', callback);
  };
};

/**
 * RoleGuard: Declarative RBAC frontend component.
 * Conditionally gates actions, buttons, and views based on the verified session user role.
 */
export const RoleGuard: React.FC<RoleGuardProps> = ({
  allowed,
  userRole: propRole,
  fallback = null,
  behavior = 'hide',
  children
}) => {
  const verifiedRole = useSyncExternalStore(
    subscribeVerifiedRole,
    () => propRole || getVerifiedUserRole(),
    () => propRole || 'VIEWER'
  );

  useEffect(() => {
    if (!propRole) {
      void fetchVerifiedUserRole();
    }
  }, [propRole]);

  // Evaluate verified server session role (least-privilege VIEWER until verified)
  const effectiveRole = propRole || verifiedRole;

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
