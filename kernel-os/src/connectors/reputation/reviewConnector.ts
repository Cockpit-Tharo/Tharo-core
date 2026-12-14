import { Request, Response } from 'express';
import Tenant from '../../core/tenant/Tenant';
import Customer from '../../core/messaging/Customer';
import SalonSettings from '../../models/salon/SalonSettings';
import { assertSafeOutboundUrlSyntax } from '../../core/security/safeHttpClient';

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
      customer.markModified('customFields');
      await customer.save();

      console.log(`[Review Shield] Customer ${customer.phone} clicked review tracking link for Tenant: ${tenant.slug}`);
    }

    // Resolve Google Review URL from SalonSettings first, then ecosystemConnectors, then legacy tenant field
    const salonSettings: any = await SalonSettings.findOne({ tenantId: tenant._id.toString() })
      .sort({ branchId: 1 })
      .select('googleProfile.reviewUrl googleProfile.mapsUrl')
      .lean();
    const candidates = [
      salonSettings?.googleProfile?.reviewUrl,
      salonSettings?.googleProfile?.mapsUrl,
      (tenant as any).ecosystemConnectors?.googleReviews?.reviewUrl,
      (tenant as any).googleReviewUrl,
    ];
    let targetUrl = 'https://maps.google.com';
    for (const c of candidates) {
      const s = String(c || '').trim();
      if (!s) continue;
      try {
        assertSafeOutboundUrlSyntax(s, { allowHttp: process.env.NODE_ENV !== 'production' });
        targetUrl = s;
        break;
      } catch {
        // Ignore unsafe URL candidates
      }
    }
    return res.redirect(302, targetUrl);
  } catch (err: any) {
    console.error('[Review Redirect Error]:', err.message);
    return res.redirect(302, 'https://maps.google.com');
  }
}
