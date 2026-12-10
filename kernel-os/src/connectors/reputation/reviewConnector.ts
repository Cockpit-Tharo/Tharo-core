import { Request, Response } from 'express';
import Tenant from '../../core/tenant/Tenant';
import Customer from '../../core/messaging/Customer';
import Message from '../../core/messaging/Message';

export interface IReviewConfig {
  googleReviewUrl: string; // e.g. "https://g.page/r/example/review"
  practoReviewUrl?: string;
  minStarRatingForPublic: number; // Default 4 stars
}

/**
 * Generates trackable short URL for review campaigns.
 * Format: https://api.yourdomain.com/r/{tenantId}/{customerId}
 */
export function generateReviewTrackingUrl(baseUrl: string, tenantId: string, customerId: string): string {
  return `${baseUrl}/r/${tenantId}/${customerId}`;
}

/**
 * Express Handler: Tracking Proxy Endpoint (GET /r/:tenantId/:customerId)
 * Logs the click event and redirects the customer to Google Maps.
 */
export async function handleReviewRedirectProxy(req: Request, res: Response) {
  const { tenantId, customerId } = req.params;

  try {
    const tenant = await Tenant.findById(tenantId);
    if (!tenant) return res.status(404).send('Business not found');

    const customer = await Customer.findOne({ _id: customerId, tenantId: tenant._id });
    if (customer) {
      // Record click event in customFields
      const currentFields = customer.customFields || new Map();
      currentFields.set('reviewLinkClicked', true);
      currentFields.set('reviewLinkClickedAt', new Date());
      customer.customFields = currentFields;
      await customer.save();

      console.log(`[Review Shield] Customer ${customer.phone} clicked review tracking link for Tenant: ${tenant.slug}`);
    }

    // Default fallback to Google Review URL configured for tenant (scheme-validated)
    const rawTarget = String((tenant as any).googleReviewUrl || '').trim();
    const targetUrl = /^https?:\/\//i.test(rawTarget) ? rawTarget : 'https://maps.google.com';
    return res.redirect(302, targetUrl);
  } catch (err: any) {
    console.error('[Review Redirect Error]:', err.message);
    return res.redirect(302, 'https://maps.google.com');
  }
}
