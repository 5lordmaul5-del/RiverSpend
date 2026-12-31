import { riverPayRecurringStripe, riverPayUser, fail } from '../../../../lib/riverpay/stripe-server';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Metodo non consentito.' });
  try {
    const auth = await riverPayUser(req);
    if (auth.error) return res.status(auth.status).json({ error: auth.error });
    if (process.env.RIVERPAY_RECURRING_ENABLED !== 'true') {
      return res.status(200).json({ plans: [] });
    }
    const stripe = riverPayRecurringStripe();
    const prices = await stripe.prices.list({ active: true, type: 'recurring', limit: 100, expand: ['data.product'] });
    const available = prices.data.flatMap(price => {
      const product = price.product;
      const serviceCode = price.metadata?.riverspend_service_code || product?.metadata?.riverspend_service_code;
      if (!product || product.deleted || !product.active || !serviceCode || !price.recurring) return [];
      return [{
        priceId: price.id, serviceCode,
        planCode: product.metadata?.riverspend_plan_code || price.lookup_key || price.id,
        name: product.name, description: product.description || '',
        amountMinor: price.unit_amount, currency: String(price.currency || 'eur').toUpperCase(),
        interval: price.recurring.interval, intervalCount: price.recurring.interval_count || 1
      }];
    });
    return res.status(200).json({ plans: available });
  } catch (error) { return fail(res, error); }
}
